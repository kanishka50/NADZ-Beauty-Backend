import { Router } from 'express'
import {
  getCoupons,
  getCoupon,
  createNewCoupon,
  updateExistingCoupon,
  deleteExistingCoupon,
  toggleCouponStatus
} from '../../controllers/admin/couponController'
import { authenticate, isAdmin } from '../../middleware/auth'

const router = Router()

// All routes require admin authentication
router.use(authenticate, isAdmin)

// GET /api/admin/coupons - Get all coupons
router.get('/', getCoupons)

// GET /api/admin/coupons/:id - Get single coupon
router.get('/:id', getCoupon)

// POST /api/admin/coupons - Create new coupon
router.post('/', createNewCoupon)

// PUT /api/admin/coupons/:id - Update coupon
router.put('/:id', updateExistingCoupon)

// DELETE /api/admin/coupons/:id - Delete coupon
router.delete('/:id', deleteExistingCoupon)

// PATCH /api/admin/coupons/:id/toggle - Toggle coupon active status
router.patch('/:id/toggle', toggleCouponStatus)

export default router
