import { Request, Response } from 'express'
import bcrypt from 'bcrypt'
import { generateToken } from '../../utils/jwt'
import {
  validatePassword,
  validateEmail,
  validateFullName,
  validatePhone
} from '../../utils/validation'
import {
  findUserByEmail,
  findUserById,
  findUserByEmailToken,
  findUserByResetToken,
  emailExists,
  createUser,
  verifyUserEmail,
  updateUserLastLogin,
  createPasswordResetToken,
  resetUserPassword,
  regenerateEmailToken,
  getSafeUser
} from '../../models/userModel'
import { AuthRequest } from '../../types'
import { emailService } from '../../services/emailService'

const SALT_ROUNDS = 12

/**
 * Customer Registration
 * POST /api/auth/register
 */
export const register = async (req: Request, res: Response): Promise<void> => {
  try {
    const { full_name, email, password, confirm_password, phone, newsletter_subscribed } = req.body

    // Validate required fields
    if (!full_name || !email || !password) {
      res.status(400).json({
        success: false,
        error: 'Full name, email, and password are required'
      })
      return
    }

    // Validate full name
    const nameValidation = validateFullName(full_name)
    if (!nameValidation.isValid) {
      res.status(400).json({
        success: false,
        error: nameValidation.error
      })
      return
    }

    // Validate email format
    if (!validateEmail(email)) {
      res.status(400).json({
        success: false,
        error: 'Please enter a valid email address'
      })
      return
    }

    // Validate password
    const passwordValidation = validatePassword(password)
    if (!passwordValidation.isValid) {
      res.status(400).json({
        success: false,
        error: 'Password does not meet requirements',
        details: passwordValidation.errors
      })
      return
    }

    // Check password confirmation
    if (confirm_password && password !== confirm_password) {
      res.status(400).json({
        success: false,
        error: 'Passwords do not match'
      })
      return
    }

    // Validate phone if provided
    if (phone && !validatePhone(phone)) {
      res.status(400).json({
        success: false,
        error: 'Please enter a valid Sri Lankan phone number'
      })
      return
    }

    // Check if email already exists
    const exists = await emailExists(email.toLowerCase())
    if (exists) {
      res.status(409).json({
        success: false,
        error: 'An account with this email already exists'
      })
      return
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, SALT_ROUNDS)

    // Create user
    const userId = await createUser({
      full_name: full_name.trim(),
      email: email.toLowerCase().trim(),
      password: hashedPassword,
      phone: phone?.trim() || undefined,
      newsletter_subscribed: newsletter_subscribed || false
    })

    // Get created user
    const user = await findUserById(userId)

    if (!user) {
      res.status(500).json({
        success: false,
        error: 'Failed to create account'
      })
      return
    }

    // Send verification email
    if (user.email_verified_token) {
      await emailService.sendVerificationEmail(
        user.email,
        user.full_name,
        user.email_verified_token
      )
    }

    res.status(201).json({
      success: true,
      message: 'Registration successful. Please check your email to verify your account.',
      data: {
        user: getSafeUser(user),
        // Include token for development/testing (remove in production if email verification required)
        ...(process.env.NODE_ENV === 'development' && { email_verification_token: user.email_verified_token })
      }
    })
  } catch (error) {
    console.error('Registration error:', error)
    res.status(500).json({
      success: false,
      error: 'Registration failed. Please try again.'
    })
  }
}

/**
 * Customer Login
 * POST /api/auth/login
 */
export const login = async (req: Request, res: Response): Promise<void> => {
  try {
    const { email, password, remember_me } = req.body

    // Validate required fields
    if (!email || !password) {
      res.status(400).json({
        success: false,
        error: 'Email and password are required'
      })
      return
    }

    // Find user by email
    const user = await findUserByEmail(email.toLowerCase())

    if (!user) {
      res.status(401).json({
        success: false,
        error: 'Invalid email or password'
      })
      return
    }

    // Check if user is blocked
    if (user.is_blocked) {
      res.status(403).json({
        success: false,
        error: 'Your account has been blocked. Please contact support.'
      })
      return
    }

    // Check if user is active
    if (!user.is_active) {
      res.status(403).json({
        success: false,
        error: 'Your account is inactive. Please contact support.'
      })
      return
    }

    // Verify password
    const isPasswordValid = await bcrypt.compare(password, user.password)

    if (!isPasswordValid) {
      res.status(401).json({
        success: false,
        error: 'Invalid email or password'
      })
      return
    }

    // Check if email verification is required (controlled by REQUIRE_EMAIL_VERIFICATION env var)
    const requireEmailVerification = process.env.REQUIRE_EMAIL_VERIFICATION === 'true'

    if (requireEmailVerification && !user.email_verified_at) {
      res.status(403).json({
        success: false,
        error: 'Please verify your email address before logging in',
        code: 'EMAIL_NOT_VERIFIED'
      })
      return
    }

    // Get client IP address
    const ipAddress = req.ip || req.socket.remoteAddress || 'unknown'

    // Update last login
    await updateUserLastLogin(user.id, ipAddress)

    // Generate JWT token
    const token = generateToken({
      id: user.id,
      email: user.email,
      role: 'customer'
    })

    res.status(200).json({
      success: true,
      message: 'Login successful',
      data: {
        user: getSafeUser(user),
        token,
        token_type: 'Bearer',
        expires_in: remember_me ? '30d' : '7d'
      }
    })
  } catch (error) {
    console.error('Login error:', error)
    res.status(500).json({
      success: false,
      error: 'Login failed. Please try again.'
    })
  }
}

/**
 * Customer Logout
 * POST /api/auth/logout
 */
export const logout = async (_req: Request, res: Response): Promise<void> => {
  // JWT is stateless, so logout is handled client-side by removing the token
  // This endpoint can be used for logging purposes or to invalidate refresh tokens in the future
  res.status(200).json({
    success: true,
    message: 'Logged out successfully'
  })
}

/**
 * Verify Email
 * POST /api/auth/verify-email
 */
export const verifyEmail = async (req: Request, res: Response): Promise<void> => {
  try {
    const { token } = req.body

    if (!token) {
      res.status(400).json({
        success: false,
        error: 'Verification token is required'
      })
      return
    }

    // Find user by token
    const user = await findUserByEmailToken(token)

    if (!user) {
      res.status(400).json({
        success: false,
        error: 'Invalid or expired verification token'
      })
      return
    }

    // Check if already verified
    if (user.email_verified_at) {
      res.status(400).json({
        success: false,
        error: 'Email is already verified'
      })
      return
    }

    // Verify email
    await verifyUserEmail(user.id)

    // Send welcome email
    await emailService.sendWelcomeEmail(user.email, user.full_name)

    res.status(200).json({
      success: true,
      message: 'Email verified successfully. You can now log in.'
    })
  } catch (error) {
    console.error('Email verification error:', error)
    res.status(500).json({
      success: false,
      error: 'Email verification failed. Please try again.'
    })
  }
}

/**
 * Resend Verification Email
 * POST /api/auth/resend-verification
 */
export const resendVerification = async (req: Request, res: Response): Promise<void> => {
  try {
    const { email } = req.body

    if (!email) {
      res.status(400).json({
        success: false,
        error: 'Email is required'
      })
      return
    }

    // Find user
    const user = await findUserByEmail(email.toLowerCase())

    if (!user) {
      // Don't reveal if email exists for security
      res.status(200).json({
        success: true,
        message: 'If an account exists with this email, a verification link has been sent.'
      })
      return
    }

    // Check if already verified
    if (user.email_verified_at) {
      res.status(400).json({
        success: false,
        error: 'Email is already verified'
      })
      return
    }

    // Generate new token
    const newToken = await regenerateEmailToken(user.id)

    // Send verification email
    await emailService.sendVerificationEmail(
      user.email,
      user.full_name,
      newToken
    )

    res.status(200).json({
      success: true,
      message: 'Verification email sent. Please check your inbox.',
      // Include token for development/testing (remove in production)
      ...(process.env.NODE_ENV === 'development' && { data: { token: newToken } })
    })
  } catch (error) {
    console.error('Resend verification error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to resend verification email. Please try again.'
    })
  }
}

/**
 * Forgot Password
 * POST /api/auth/forgot-password
 */
export const forgotPassword = async (req: Request, res: Response): Promise<void> => {
  try {
    const { email } = req.body

    if (!email) {
      res.status(400).json({
        success: false,
        error: 'Email is required'
      })
      return
    }

    // Find user
    const user = await findUserByEmail(email.toLowerCase())

    // Always return success to prevent email enumeration
    if (!user) {
      res.status(200).json({
        success: true,
        message: 'If an account exists with this email, a password reset link has been sent.'
      })
      return
    }

    // Generate reset token
    const resetToken = await createPasswordResetToken(user.id)

    // Send password reset email
    await emailService.sendPasswordResetEmail(
      user.email,
      user.full_name,
      resetToken
    )

    res.status(200).json({
      success: true,
      message: 'If an account exists with this email, a password reset link has been sent.',
      // Include token for development/testing (remove in production)
      ...(process.env.NODE_ENV === 'development' && { data: { token: resetToken } })
    })
  } catch (error) {
    console.error('Forgot password error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to process request. Please try again.'
    })
  }
}

/**
 * Reset Password
 * POST /api/auth/reset-password
 */
export const resetPassword = async (req: Request, res: Response): Promise<void> => {
  try {
    const { token, password, confirm_password } = req.body

    if (!token || !password) {
      res.status(400).json({
        success: false,
        error: 'Token and new password are required'
      })
      return
    }

    // Validate password
    const passwordValidation = validatePassword(password)
    if (!passwordValidation.isValid) {
      res.status(400).json({
        success: false,
        error: 'Password does not meet requirements',
        details: passwordValidation.errors
      })
      return
    }

    // Check password confirmation
    if (confirm_password && password !== confirm_password) {
      res.status(400).json({
        success: false,
        error: 'Passwords do not match'
      })
      return
    }

    // Find user by reset token
    const user = await findUserByResetToken(token)

    if (!user) {
      res.status(400).json({
        success: false,
        error: 'Invalid or expired reset token'
      })
      return
    }

    // Hash new password
    const hashedPassword = await bcrypt.hash(password, SALT_ROUNDS)

    // Reset password
    await resetUserPassword(user.id, hashedPassword)

    // TODO: Send password changed confirmation email
    // await sendPasswordChangedEmail(user.email)

    res.status(200).json({
      success: true,
      message: 'Password reset successful. You can now log in with your new password.'
    })
  } catch (error) {
    console.error('Reset password error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to reset password. Please try again.'
    })
  }
}

/**
 * Get Current User Profile
 * GET /api/auth/me
 */
export const getMe = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({
        success: false,
        error: 'Authentication required'
      })
      return
    }

    const user = await findUserById(req.user.id)

    if (!user) {
      res.status(404).json({
        success: false,
        error: 'User not found'
      })
      return
    }

    res.status(200).json({
      success: true,
      data: { user: getSafeUser(user) }
    })
  } catch (error) {
    console.error('Get profile error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to get profile'
    })
  }
}
