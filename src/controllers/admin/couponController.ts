import { Request, Response } from 'express'
import { AuthRequest } from '../../types'
import {
  createCoupon,
  updateCoupon,
  deleteCoupon,
  getCouponById,
  getCouponByCode,
  getAllCoupons,
  getCouponUsageHistory,
  CreateCouponData,
  UpdateCouponData
} from '../../models/couponModel'

/**
 * Get all coupons with pagination and filters
 * GET /api/admin/coupons
 */
export const getCoupons = async (req: Request, res: Response): Promise<void> => {
  try {
    const filters = {
      is_active: req.query.is_active === 'true' ? true : req.query.is_active === 'false' ? false : undefined,
      search: req.query.search as string,
      page: parseInt(req.query.page as string) || 1,
      limit: parseInt(req.query.limit as string) || 20
    }

    const { coupons, total } = await getAllCoupons(filters)

    res.json({
      success: true,
      data: {
        coupons,
        pagination: {
          page: filters.page,
          limit: filters.limit,
          total,
          totalPages: Math.ceil(total / filters.limit)
        }
      }
    })
  } catch (error) {
    console.error('Error fetching coupons:', error)
    res.status(500).json({ success: false, error: 'Failed to fetch coupons' })
  }
}

/**
 * Get single coupon by ID
 * GET /api/admin/coupons/:id
 */
export const getCoupon = async (req: Request, res: Response): Promise<void> => {
  try {
    const couponId = parseInt(req.params.id)

    if (!couponId) {
      res.status(400).json({ success: false, error: 'Invalid coupon ID' })
      return
    }

    const coupon = await getCouponById(couponId)

    if (!coupon) {
      res.status(404).json({ success: false, error: 'Coupon not found' })
      return
    }

    // Get usage history
    const usageHistory = await getCouponUsageHistory(couponId)

    res.json({
      success: true,
      data: {
        coupon,
        usageHistory
      }
    })
  } catch (error) {
    console.error('Error fetching coupon:', error)
    res.status(500).json({ success: false, error: 'Failed to fetch coupon' })
  }
}

/**
 * Create a new coupon
 * POST /api/admin/coupons
 */
export const createNewCoupon = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const {
      code,
      description,
      discount_type,
      discount_value,
      minimum_order_amount,
      maximum_discount_amount,
      usage_limit,
      usage_limit_per_user,
      start_date,
      end_date,
      is_active
    } = req.body

    // Validation
    if (!code || !code.trim()) {
      res.status(400).json({ success: false, error: 'Coupon code is required' })
      return
    }

    if (!discount_type || !['percentage', 'fixed'].includes(discount_type)) {
      res.status(400).json({ success: false, error: 'Invalid discount type' })
      return
    }

    if (discount_value === undefined || discount_value <= 0) {
      res.status(400).json({ success: false, error: 'Discount value must be greater than 0' })
      return
    }

    if (discount_type === 'percentage' && discount_value > 100) {
      res.status(400).json({ success: false, error: 'Percentage discount cannot exceed 100%' })
      return
    }

    // Check if code already exists
    const existingCoupon = await getCouponByCode(code)
    if (existingCoupon) {
      res.status(400).json({ success: false, error: 'A coupon with this code already exists' })
      return
    }

    const couponData: CreateCouponData = {
      code: code.trim().toUpperCase(),
      description: description?.trim() || null,
      discount_type,
      discount_value,
      minimum_order_amount: minimum_order_amount || 0,
      maximum_discount_amount: maximum_discount_amount || null,
      usage_limit: usage_limit || null,
      usage_limit_per_user: usage_limit_per_user ?? 1,
      start_date: start_date || null,
      end_date: end_date || null,
      is_active: is_active ?? true,
      created_by: req.user?.id
    }

    const couponId = await createCoupon(couponData)
    const newCoupon = await getCouponById(couponId)

    res.status(201).json({
      success: true,
      message: 'Coupon created successfully',
      data: newCoupon
    })
  } catch (error) {
    console.error('Error creating coupon:', error)
    res.status(500).json({ success: false, error: 'Failed to create coupon' })
  }
}

/**
 * Update an existing coupon
 * PUT /api/admin/coupons/:id
 */
export const updateExistingCoupon = async (req: Request, res: Response): Promise<void> => {
  try {
    const couponId = parseInt(req.params.id)

    if (!couponId) {
      res.status(400).json({ success: false, error: 'Invalid coupon ID' })
      return
    }

    const existingCoupon = await getCouponById(couponId)
    if (!existingCoupon) {
      res.status(404).json({ success: false, error: 'Coupon not found' })
      return
    }

    const {
      code,
      description,
      discount_type,
      discount_value,
      minimum_order_amount,
      maximum_discount_amount,
      usage_limit,
      usage_limit_per_user,
      start_date,
      end_date,
      is_active
    } = req.body

    // Validation
    if (discount_type && !['percentage', 'fixed'].includes(discount_type)) {
      res.status(400).json({ success: false, error: 'Invalid discount type' })
      return
    }

    if (discount_value !== undefined && discount_value <= 0) {
      res.status(400).json({ success: false, error: 'Discount value must be greater than 0' })
      return
    }

    const effectiveDiscountType = discount_type || existingCoupon.discount_type
    const effectiveDiscountValue = discount_value !== undefined ? discount_value : existingCoupon.discount_value

    if (effectiveDiscountType === 'percentage' && effectiveDiscountValue > 100) {
      res.status(400).json({ success: false, error: 'Percentage discount cannot exceed 100%' })
      return
    }

    // Check if new code already exists (if code is being changed)
    if (code && code.toUpperCase() !== existingCoupon.code) {
      const duplicateCoupon = await getCouponByCode(code)
      if (duplicateCoupon) {
        res.status(400).json({ success: false, error: 'A coupon with this code already exists' })
        return
      }
    }

    const updateData: UpdateCouponData = {}

    if (code !== undefined) updateData.code = code.trim()
    if (description !== undefined) updateData.description = description?.trim() || null
    if (discount_type !== undefined) updateData.discount_type = discount_type
    if (discount_value !== undefined) updateData.discount_value = discount_value
    if (minimum_order_amount !== undefined) updateData.minimum_order_amount = minimum_order_amount
    if (maximum_discount_amount !== undefined) updateData.maximum_discount_amount = maximum_discount_amount
    if (usage_limit !== undefined) updateData.usage_limit = usage_limit
    if (usage_limit_per_user !== undefined) updateData.usage_limit_per_user = usage_limit_per_user
    if (start_date !== undefined) updateData.start_date = start_date
    if (end_date !== undefined) updateData.end_date = end_date
    if (is_active !== undefined) updateData.is_active = is_active

    await updateCoupon(couponId, updateData)
    const updatedCoupon = await getCouponById(couponId)

    res.json({
      success: true,
      message: 'Coupon updated successfully',
      data: updatedCoupon
    })
  } catch (error) {
    console.error('Error updating coupon:', error)
    res.status(500).json({ success: false, error: 'Failed to update coupon' })
  }
}

/**
 * Delete a coupon
 * DELETE /api/admin/coupons/:id
 */
export const deleteExistingCoupon = async (req: Request, res: Response): Promise<void> => {
  try {
    const couponId = parseInt(req.params.id)

    if (!couponId) {
      res.status(400).json({ success: false, error: 'Invalid coupon ID' })
      return
    }

    const coupon = await getCouponById(couponId)
    if (!coupon) {
      res.status(404).json({ success: false, error: 'Coupon not found' })
      return
    }

    await deleteCoupon(couponId)

    res.json({
      success: true,
      message: 'Coupon deleted successfully'
    })
  } catch (error) {
    console.error('Error deleting coupon:', error)
    res.status(500).json({ success: false, error: 'Failed to delete coupon' })
  }
}

/**
 * Toggle coupon active status
 * PATCH /api/admin/coupons/:id/toggle
 */
export const toggleCouponStatus = async (req: Request, res: Response): Promise<void> => {
  try {
    const couponId = parseInt(req.params.id)

    if (!couponId) {
      res.status(400).json({ success: false, error: 'Invalid coupon ID' })
      return
    }

    const coupon = await getCouponById(couponId)
    if (!coupon) {
      res.status(404).json({ success: false, error: 'Coupon not found' })
      return
    }

    await updateCoupon(couponId, { is_active: !coupon.is_active })
    const updatedCoupon = await getCouponById(couponId)

    res.json({
      success: true,
      message: `Coupon ${updatedCoupon?.is_active ? 'activated' : 'deactivated'} successfully`,
      data: updatedCoupon
    })
  } catch (error) {
    console.error('Error toggling coupon status:', error)
    res.status(500).json({ success: false, error: 'Failed to toggle coupon status' })
  }
}
