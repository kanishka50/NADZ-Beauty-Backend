import { Router } from 'express'
import {
  register,
  login,
  logout,
  verifyEmail,
  resendVerification,
  forgotPassword,
  resetPassword,
  getMe
} from '../../controllers/public/authController'
import { authenticate } from '../../middleware/auth'

const router = Router()

/**
 * @route   POST /api/auth/register
 * @desc    Register a new customer
 * @access  Public
 * @body    { full_name, email, password, confirm_password?, phone?, newsletter_subscribed? }
 */
router.post('/register', register)

/**
 * @route   POST /api/auth/login
 * @desc    Login customer
 * @access  Public
 * @body    { email, password, remember_me? }
 */
router.post('/login', login)

/**
 * @route   POST /api/auth/logout
 * @desc    Logout customer
 * @access  Public
 */
router.post('/logout', logout)

/**
 * @route   POST /api/auth/verify-email
 * @desc    Verify customer email
 * @access  Public
 * @body    { token }
 */
router.post('/verify-email', verifyEmail)

/**
 * @route   POST /api/auth/resend-verification
 * @desc    Resend email verification link
 * @access  Public
 * @body    { email }
 */
router.post('/resend-verification', resendVerification)

/**
 * @route   POST /api/auth/forgot-password
 * @desc    Request password reset link
 * @access  Public
 * @body    { email }
 */
router.post('/forgot-password', forgotPassword)

/**
 * @route   POST /api/auth/reset-password
 * @desc    Reset password with token
 * @access  Public
 * @body    { token, password, confirm_password? }
 */
router.post('/reset-password', resetPassword)

/**
 * @route   GET /api/auth/me
 * @desc    Get current logged in user profile
 * @access  Private (requires authentication)
 */
router.get('/me', authenticate, getMe)

export default router
