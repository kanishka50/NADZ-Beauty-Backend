import { Router } from 'express'
import { authenticate, isAdmin } from '../../middleware/auth'
import {
  adminLogin,
  getAdminProfile,
  updateProfile,
  changePassword,
  adminLogout,
} from '../../controllers/admin/authController'

const router = Router()

// Admin login (public route)
router.post('/login', adminLogin)

// Admin profile (protected routes)
router.get('/profile', authenticate, isAdmin, getAdminProfile)
router.put('/profile', authenticate, isAdmin, updateProfile)

// Admin password change (protected route)
router.post('/change-password', authenticate, isAdmin, changePassword)

// Admin logout (protected route)
router.post('/logout', authenticate, isAdmin, adminLogout)

export default router
