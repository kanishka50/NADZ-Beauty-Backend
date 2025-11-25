import { Request, Response } from 'express'
import bcrypt from 'bcrypt'
import { AuthRequest } from '../../types'
import {
  findAdminByEmail,
  findAdminById,
  updateAdminLastLogin,
  updateAdminPassword,
  updateAdminProfile,
  logAdminActivity,
} from '../../models/adminModel'
import { generateToken } from '../../utils/jwt'
import { successResponse, errorResponse } from '../../utils/response'

/**
 * Admin Login
 * POST /api/admin/auth/login
 */
export const adminLogin = async (req: Request, res: Response): Promise<void> => {
  try {
    const { email, password } = req.body

    // Validation
    if (!email || !password) {
      errorResponse(res, 'Email and password are required', 400)
      return
    }

    // Find admin by email
    const admin = await findAdminByEmail(email)

    if (!admin) {
      errorResponse(res, 'Invalid credentials', 401)
      return
    }

    // Verify password
    const isPasswordValid = await bcrypt.compare(password, admin.password)

    if (!isPasswordValid) {
      errorResponse(res, 'Invalid credentials', 401)
      return
    }

    // Check if admin is active
    if (!admin.is_active) {
      errorResponse(res, 'Account is inactive', 403)
      return
    }

    // Generate JWT token
    const token = generateToken({
      id: admin.id,
      email: admin.email,
      role: 'admin',
    })

    // Update last login
    const ipAddress = req.ip || req.socket.remoteAddress || 'unknown'
    await updateAdminLastLogin(admin.id, ipAddress)

    // Log activity
    await logAdminActivity(admin.id, 'login', 'Admin logged in', ipAddress)

    // Send response
    successResponse(
      res,
      {
        token,
        admin: {
          id: admin.id,
          name: admin.name,
          email: admin.email,
          phone: admin.phone,
          profile_photo: admin.profile_photo,
          last_login_at: admin.last_login_at,
        },
      },
      'Login successful'
    )
  } catch (error) {
    console.error('Admin login error:', error)
    errorResponse(res, 'Login failed', 500)
  }
}

/**
 * Get Admin Profile
 * GET /api/admin/auth/profile
 */
export const getAdminProfile = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    if (!req.user) {
      errorResponse(res, 'Unauthorized', 401)
      return
    }

    const admin = await findAdminById(req.user.id)

    if (!admin) {
      errorResponse(res, 'Admin not found', 404)
      return
    }

    successResponse(res, {
      id: admin.id,
      name: admin.name,
      email: admin.email,
      phone: admin.phone,
      profile_photo: admin.profile_photo,
      last_login_at: admin.last_login_at,
      created_at: admin.created_at,
    })
  } catch (error) {
    console.error('Get admin profile error:', error)
    errorResponse(res, 'Failed to get profile', 500)
  }
}

/**
 * Update Admin Profile
 * PUT /api/admin/auth/profile
 */
export const updateProfile = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    if (!req.user) {
      errorResponse(res, 'Unauthorized', 401)
      return
    }

    const { name, email, phone } = req.body

    // Validate at least one field is provided
    if (!name && !email && phone === undefined) {
      errorResponse(res, 'At least one field is required', 400)
      return
    }

    // Update profile
    await updateAdminProfile(req.user.id, { name, email, phone })

    // Log activity
    await logAdminActivity(
      req.user.id,
      'profile_update',
      'Admin updated profile'
    )

    // Get updated profile
    const admin = await findAdminById(req.user.id)

    successResponse(
      res,
      {
        id: admin!.id,
        name: admin!.name,
        email: admin!.email,
        phone: admin!.phone,
        profile_photo: admin!.profile_photo,
      },
      'Profile updated successfully'
    )
  } catch (error) {
    console.error('Update profile error:', error)
    errorResponse(res, 'Failed to update profile', 500)
  }
}

/**
 * Change Admin Password
 * POST /api/admin/auth/change-password
 */
export const changePassword = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    if (!req.user) {
      errorResponse(res, 'Unauthorized', 401)
      return
    }

    const { currentPassword, newPassword } = req.body

    // Validation
    if (!currentPassword || !newPassword) {
      errorResponse(res, 'Current and new password are required', 400)
      return
    }

    // Password strength validation
    if (newPassword.length < 12) {
      errorResponse(res, 'New password must be at least 12 characters', 400)
      return
    }

    // Get admin
    const admin = await findAdminById(req.user.id)

    if (!admin) {
      errorResponse(res, 'Admin not found', 404)
      return
    }

    // Verify current password
    const isPasswordValid = await bcrypt.compare(currentPassword, admin.password)

    if (!isPasswordValid) {
      errorResponse(res, 'Current password is incorrect', 401)
      return
    }

    // Hash new password
    const hashedPassword = await bcrypt.hash(newPassword, 10)

    // Update password
    await updateAdminPassword(req.user.id, hashedPassword)

    // Log activity
    await logAdminActivity(
      req.user.id,
      'password_change',
      'Admin changed password'
    )

    successResponse(res, null, 'Password changed successfully')
  } catch (error) {
    console.error('Change password error:', error)
    errorResponse(res, 'Failed to change password', 500)
  }
}

/**
 * Admin Logout
 * POST /api/admin/auth/logout
 */
export const adminLogout = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    if (!req.user) {
      errorResponse(res, 'Unauthorized', 401)
      return
    }

    // Log activity
    await logAdminActivity(req.user.id, 'logout', 'Admin logged out')

    successResponse(res, null, 'Logout successful')
  } catch (error) {
    console.error('Logout error:', error)
    errorResponse(res, 'Logout failed', 500)
  }
}
