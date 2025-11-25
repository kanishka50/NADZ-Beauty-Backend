import { Router, Response } from 'express'
import { AuthRequest } from '../types'
import { authenticate } from '../middleware/auth'
import { validateCoupon } from '../models/couponModel'

const router = Router()

/**
 * Validate a coupon code
 * POST /api/coupons/validate
 * Body: { code: string, order_total: number }
 */
router.post('/validate', authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id
    const { code, order_total } = req.body

    if (!userId) {
      res.status(401).json({ success: false, error: 'Authentication required' })
      return
    }

    if (!code) {
      res.status(400).json({ success: false, error: 'Coupon code is required' })
      return
    }

    if (!order_total || order_total <= 0) {
      res.status(400).json({ success: false, error: 'Valid order total is required' })
      return
    }

    const result = await validateCoupon(code, userId, order_total)

    if (!result.valid) {
      res.status(400).json({
        success: false,
        error: result.error
      })
      return
    }

    res.json({
      success: true,
      data: {
        coupon: {
          id: result.coupon?.id,
          code: result.coupon?.code,
          description: result.coupon?.description,
          discount_type: result.coupon?.discount_type,
          discount_value: result.coupon?.discount_value
        },
        discount_amount: result.discount_amount
      }
    })
  } catch (error) {
    console.error('Error validating coupon:', error)
    res.status(500).json({ success: false, error: 'Failed to validate coupon' })
  }
})

export default router
