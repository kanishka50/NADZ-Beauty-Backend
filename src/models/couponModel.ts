import { query } from '../config/database'

export interface Coupon {
  id: number
  code: string
  description: string | null
  discount_type: 'percentage' | 'fixed'
  discount_value: number
  minimum_order_amount: number | null
  maximum_discount_amount: number | null
  usage_limit: number | null
  usage_count: number
  usage_limit_per_user: number | null
  start_date: Date | null
  end_date: Date | null
  is_active: boolean
  created_by: number | null
  created_at: Date
  updated_at: Date
}

export interface CouponUsage {
  id: number
  coupon_id: number
  user_id: number
  order_id: number
  discount_applied: number
  used_at: Date
}

export interface CreateCouponData {
  code: string
  description?: string
  discount_type: 'percentage' | 'fixed'
  discount_value: number
  minimum_order_amount?: number
  maximum_discount_amount?: number
  usage_limit?: number
  usage_limit_per_user?: number
  start_date?: Date | string
  end_date?: Date | string
  is_active?: boolean
  created_by?: number
}

export interface UpdateCouponData {
  code?: string
  description?: string
  discount_type?: 'percentage' | 'fixed'
  discount_value?: number
  minimum_order_amount?: number
  maximum_discount_amount?: number
  usage_limit?: number
  usage_limit_per_user?: number
  start_date?: Date | string | null
  end_date?: Date | string | null
  is_active?: boolean
}

export interface CouponValidationResult {
  valid: boolean
  coupon?: Coupon
  error?: string
  discount_amount?: number
}

/**
 * Create a new coupon
 */
export const createCoupon = async (data: CreateCouponData): Promise<number> => {
  const sql = `
    INSERT INTO coupons (
      code, description, discount_type, discount_value,
      minimum_order_amount, maximum_discount_amount,
      usage_limit, usage_limit_per_user,
      start_date, end_date, is_active, created_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `
  const result = await query<any>(sql, [
    data.code.toUpperCase(),
    data.description || null,
    data.discount_type,
    data.discount_value,
    data.minimum_order_amount || 0,
    data.maximum_discount_amount || null,
    data.usage_limit || null,
    data.usage_limit_per_user ?? 1,
    data.start_date || null,
    data.end_date || null,
    data.is_active ?? true,
    data.created_by || null
  ])
  return result.insertId
}

/**
 * Update an existing coupon
 */
export const updateCoupon = async (id: number, data: UpdateCouponData): Promise<boolean> => {
  const fields: string[] = []
  const values: any[] = []

  if (data.code !== undefined) {
    fields.push('code = ?')
    values.push(data.code.toUpperCase())
  }
  if (data.description !== undefined) {
    fields.push('description = ?')
    values.push(data.description)
  }
  if (data.discount_type !== undefined) {
    fields.push('discount_type = ?')
    values.push(data.discount_type)
  }
  if (data.discount_value !== undefined) {
    fields.push('discount_value = ?')
    values.push(data.discount_value)
  }
  if (data.minimum_order_amount !== undefined) {
    fields.push('minimum_order_amount = ?')
    values.push(data.minimum_order_amount)
  }
  if (data.maximum_discount_amount !== undefined) {
    fields.push('maximum_discount_amount = ?')
    values.push(data.maximum_discount_amount)
  }
  if (data.usage_limit !== undefined) {
    fields.push('usage_limit = ?')
    values.push(data.usage_limit)
  }
  if (data.usage_limit_per_user !== undefined) {
    fields.push('usage_limit_per_user = ?')
    values.push(data.usage_limit_per_user)
  }
  if (data.start_date !== undefined) {
    fields.push('start_date = ?')
    values.push(data.start_date)
  }
  if (data.end_date !== undefined) {
    fields.push('end_date = ?')
    values.push(data.end_date)
  }
  if (data.is_active !== undefined) {
    fields.push('is_active = ?')
    values.push(data.is_active)
  }

  if (fields.length === 0) return false

  values.push(id)
  const sql = `UPDATE coupons SET ${fields.join(', ')} WHERE id = ?`
  const result = await query<any>(sql, values)
  return result.affectedRows > 0
}

/**
 * Delete a coupon
 */
export const deleteCoupon = async (id: number): Promise<boolean> => {
  const sql = 'DELETE FROM coupons WHERE id = ?'
  const result = await query<any>(sql, [id])
  return result.affectedRows > 0
}

/**
 * Get coupon by ID
 */
export const getCouponById = async (id: number): Promise<Coupon | null> => {
  const sql = 'SELECT * FROM coupons WHERE id = ?'
  const rows = await query<Coupon[]>(sql, [id])
  return rows[0] || null
}

/**
 * Get coupon by code
 */
export const getCouponByCode = async (code: string): Promise<Coupon | null> => {
  const sql = 'SELECT * FROM coupons WHERE code = ?'
  const rows = await query<Coupon[]>(sql, [code.toUpperCase()])
  return rows[0] || null
}

/**
 * Get all coupons with optional filters
 */
export const getAllCoupons = async (filters?: {
  is_active?: boolean
  search?: string
  page?: number
  limit?: number
}): Promise<{ coupons: Coupon[]; total: number }> => {
  const conditions: string[] = []
  const params: any[] = []

  if (filters?.is_active !== undefined) {
    conditions.push('is_active = ?')
    params.push(filters.is_active)
  }

  if (filters?.search) {
    conditions.push('(code LIKE ? OR description LIKE ?)')
    const searchTerm = `%${filters.search}%`
    params.push(searchTerm, searchTerm)
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''

  // Get total count
  const countResult = await query<any[]>(`SELECT COUNT(*) as total FROM coupons ${whereClause}`, params)
  const total = countResult[0]?.total || 0

  // Get paginated results
  const page = filters?.page || 1
  const limit = filters?.limit || 20
  const offset = (page - 1) * limit

  const sql = `
    SELECT * FROM coupons
    ${whereClause}
    ORDER BY created_at DESC
    LIMIT ${limit} OFFSET ${offset}
  `
  const coupons = await query<Coupon[]>(sql, params)

  return { coupons, total }
}

/**
 * Validate a coupon for use
 */
export const validateCoupon = async (
  code: string,
  userId: number,
  orderTotal: number
): Promise<CouponValidationResult> => {
  const coupon = await getCouponByCode(code)

  if (!coupon) {
    return { valid: false, error: 'Invalid coupon code' }
  }

  if (!coupon.is_active) {
    return { valid: false, error: 'This coupon is no longer active' }
  }

  // Check date validity
  const now = new Date()
  if (coupon.start_date && new Date(coupon.start_date) > now) {
    return { valid: false, error: 'This coupon is not yet active' }
  }
  if (coupon.end_date && new Date(coupon.end_date) < now) {
    return { valid: false, error: 'This coupon has expired' }
  }

  // Check minimum order amount
  if (coupon.minimum_order_amount && orderTotal < Number(coupon.minimum_order_amount)) {
    return {
      valid: false,
      error: `Minimum order amount of LKR ${Number(coupon.minimum_order_amount).toLocaleString()} required`
    }
  }

  // Check usage limit
  if (coupon.usage_limit && coupon.usage_count >= coupon.usage_limit) {
    return { valid: false, error: 'This coupon has reached its usage limit' }
  }

  // Check user usage limit
  if (coupon.usage_limit_per_user) {
    const userUsageCount = await getUserCouponUsageCount(coupon.id, userId)
    if (userUsageCount >= coupon.usage_limit_per_user) {
      return { valid: false, error: 'You have already used this coupon' }
    }
  }

  // Calculate discount
  let discountAmount: number
  if (coupon.discount_type === 'percentage') {
    discountAmount = (orderTotal * Number(coupon.discount_value)) / 100
    // Apply maximum discount cap if set
    if (coupon.maximum_discount_amount && discountAmount > Number(coupon.maximum_discount_amount)) {
      discountAmount = Number(coupon.maximum_discount_amount)
    }
  } else {
    discountAmount = Number(coupon.discount_value)
    // Don't let discount exceed order total
    if (discountAmount > orderTotal) {
      discountAmount = orderTotal
    }
  }

  return {
    valid: true,
    coupon,
    discount_amount: Math.round(discountAmount * 100) / 100
  }
}

/**
 * Get user's usage count for a specific coupon
 */
export const getUserCouponUsageCount = async (couponId: number, userId: number): Promise<number> => {
  const sql = 'SELECT COUNT(*) as count FROM coupon_usage WHERE coupon_id = ? AND user_id = ?'
  const result = await query<any[]>(sql, [couponId, userId])
  return result[0]?.count || 0
}

/**
 * Record coupon usage
 */
export const recordCouponUsage = async (
  couponId: number,
  userId: number,
  orderId: number,
  discountApplied: number
): Promise<void> => {
  // Insert usage record
  await query(
    'INSERT INTO coupon_usage (coupon_id, user_id, order_id, discount_applied) VALUES (?, ?, ?, ?)',
    [couponId, userId, orderId, discountApplied]
  )

  // Increment usage count on coupon
  await query('UPDATE coupons SET usage_count = usage_count + 1 WHERE id = ?', [couponId])
}

/**
 * Get coupon usage history
 */
export const getCouponUsageHistory = async (couponId: number): Promise<CouponUsage[]> => {
  const sql = `
    SELECT cu.*, u.full_name as user_name, u.email as user_email, o.order_number
    FROM coupon_usage cu
    JOIN users u ON cu.user_id = u.id
    JOIN orders o ON cu.order_id = o.id
    WHERE cu.coupon_id = ?
    ORDER BY cu.used_at DESC
  `
  return await query<CouponUsage[]>(sql, [couponId])
}
