import { query } from '../config/database'

export interface Order {
  id: number
  order_number: string
  user_id: number
  shipping_address_id: number | null
  shipping_full_name: string
  shipping_phone: string
  shipping_address_line1: string
  shipping_address_line2: string | null
  shipping_city: string
  shipping_state: string
  shipping_postal_code: string
  shipping_country: string
  payment_method_id: number | null
  payment_method: string
  payment_last4: string | null
  stripe_payment_intent_id: string | null
  stripe_charge_id: string | null
  subtotal: number
  shipping_cost: number
  tax_amount: number
  discount_amount: number
  coupon_id: number | null
  coupon_code: string | null
  grand_total: number
  display_currency: string
  payment_currency: string
  exchange_rate_used: number
  grand_total_sgd: number
  order_status: 'pending' | 'processing' | 'shipped' | 'delivered' | 'cancelled'
  payment_status: 'pending' | 'paid' | 'failed' | 'refunded'
  customer_notes: string | null
  admin_notes: string | null
  tracking_number: string | null
  carrier: string | null
  estimated_delivery_date: Date | null
  paid_at: Date | null
  processing_at: Date | null
  shipped_at: Date | null
  delivered_at: Date | null
  cancelled_at: Date | null
  created_at: Date
  updated_at: Date
}

export interface OrderItem {
  id: number
  order_id: number
  product_id: number
  variant_id: number | null
  product_name: string
  product_sku: string
  variant_details: string | null
  quantity: number
  unit_price: number
  discount_percentage: number
  line_total: number
  created_at: Date
}

export interface CreateOrderInput {
  user_id: number
  shipping_address_id?: number
  shipping_full_name: string
  shipping_phone: string
  shipping_address_line1: string
  shipping_address_line2?: string
  shipping_city: string
  shipping_state: string
  shipping_postal_code: string
  shipping_country?: string
  payment_method: string
  payment_last4?: string
  stripe_payment_intent_id?: string
  subtotal: number
  shipping_cost?: number
  tax_amount?: number
  discount_amount?: number
  coupon_id?: number
  coupon_code?: string
  grand_total: number
  exchange_rate_used: number
  grand_total_sgd: number
  customer_notes?: string
}

export interface CreateOrderItemInput {
  order_id: number
  product_id: number
  variant_id?: number
  product_name: string
  product_sku: string
  variant_details?: string
  quantity: number
  unit_price: number
  discount_percentage?: number
  line_total: number
}

/**
 * Generate unique order number
 */
export const generateOrderNumber = (): string => {
  const prefix = 'NB'
  const timestamp = Date.now().toString(36).toUpperCase()
  const random = Math.random().toString(36).substring(2, 6).toUpperCase()
  return `${prefix}-${timestamp}-${random}`
}

/**
 * Create a new order
 */
export const createOrder = async (input: CreateOrderInput): Promise<{ id: number; order_number: string }> => {
  const orderNumber = generateOrderNumber()

  const sql = `
    INSERT INTO orders (
      order_number, user_id, shipping_address_id, shipping_full_name, shipping_phone,
      shipping_address_line1, shipping_address_line2, shipping_city, shipping_state,
      shipping_postal_code, shipping_country, payment_method, payment_last4,
      stripe_payment_intent_id, subtotal, shipping_cost, tax_amount, discount_amount,
      coupon_id, coupon_code, grand_total, exchange_rate_used, grand_total_sgd, customer_notes,
      order_status, payment_status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 'pending')
  `

  const result = await query<any>(sql, [
    orderNumber,
    input.user_id,
    input.shipping_address_id || null,
    input.shipping_full_name,
    input.shipping_phone,
    input.shipping_address_line1,
    input.shipping_address_line2 || null,
    input.shipping_city,
    input.shipping_state,
    input.shipping_postal_code,
    input.shipping_country || 'Sri Lanka',
    input.payment_method,
    input.payment_last4 || null,
    input.stripe_payment_intent_id || null,
    input.subtotal,
    input.shipping_cost || 0,
    input.tax_amount || 0,
    input.discount_amount || 0,
    input.coupon_id || null,
    input.coupon_code || null,
    input.grand_total,
    input.exchange_rate_used,
    input.grand_total_sgd,
    input.customer_notes || null
  ])

  return { id: result.insertId, order_number: orderNumber }
}

/**
 * Create order item
 */
export const createOrderItem = async (input: CreateOrderItemInput): Promise<number> => {
  const sql = `
    INSERT INTO order_items (
      order_id, product_id, variant_id, product_name, product_sku,
      variant_details, quantity, unit_price, discount_percentage, line_total
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `
  const result = await query<any>(sql, [
    input.order_id,
    input.product_id,
    input.variant_id || null,
    input.product_name,
    input.product_sku,
    input.variant_details || null,
    input.quantity,
    input.unit_price,
    input.discount_percentage || 0,
    input.line_total
  ])
  return result.insertId
}

/**
 * Get order by ID
 */
export const getOrderById = async (id: number): Promise<Order | null> => {
  const sql = 'SELECT * FROM orders WHERE id = ?'
  const rows = await query<Order[]>(sql, [id])
  return rows[0] || null
}

/**
 * Get order by order number
 */
export const getOrderByNumber = async (orderNumber: string): Promise<Order | null> => {
  const sql = 'SELECT * FROM orders WHERE order_number = ?'
  const rows = await query<Order[]>(sql, [orderNumber])
  return rows[0] || null
}

/**
 * Get order with items
 */
export const getOrderWithItems = async (orderId: number, userId?: number): Promise<{ order: Order; items: OrderItem[] } | null> => {
  let sql = 'SELECT * FROM orders WHERE id = ?'
  const params: any[] = [orderId]

  if (userId) {
    sql += ' AND user_id = ?'
    params.push(userId)
  }

  const orders = await query<Order[]>(sql, params)
  if (!orders[0]) return null

  const items = await query<OrderItem[]>(
    'SELECT * FROM order_items WHERE order_id = ?',
    [orderId]
  )

  return { order: orders[0], items }
}

/**
 * Get orders for a user
 */
export const getOrdersByUserId = async (
  userId: number,
  page: number = 1,
  limit: number = 10
): Promise<{ orders: Order[]; total: number }> => {
  // Ensure numeric values for LIMIT and OFFSET (mysql2 can be strict about types)
  const numericLimit = Number(limit) || 10
  const numericOffset = (Number(page) - 1) * numericLimit

  const countResult = await query<any[]>(
    'SELECT COUNT(*) as total FROM orders WHERE user_id = ?',
    [userId]
  )
  const total = countResult[0]?.total || 0

  const orders = await query<Order[]>(
    `SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC LIMIT ${numericLimit} OFFSET ${numericOffset}`,
    [userId]
  )

  return { orders, total }
}

/**
 * Update order payment status
 */
export const updateOrderPaymentStatus = async (
  orderId: number,
  paymentStatus: string,
  stripeChargeId?: string
): Promise<boolean> => {
  let sql = 'UPDATE orders SET payment_status = ?'
  const params: any[] = [paymentStatus]

  if (paymentStatus === 'paid') {
    sql += ', paid_at = NOW()'
  }

  if (stripeChargeId) {
    sql += ', stripe_charge_id = ?'
    params.push(stripeChargeId)
  }

  sql += ' WHERE id = ?'
  params.push(orderId)

  const result = await query<any>(sql, params)
  return result.affectedRows > 0
}

/**
 * Update order status
 */
export const updateOrderStatus = async (
  orderId: number,
  status: string
): Promise<boolean> => {
  let sql = 'UPDATE orders SET order_status = ?'
  const params: any[] = [status]

  // Set timestamp based on status
  switch (status) {
    case 'processing':
      sql += ', processing_at = NOW()'
      break
    case 'shipped':
      sql += ', shipped_at = NOW()'
      break
    case 'delivered':
      sql += ', delivered_at = NOW()'
      break
    case 'cancelled':
      sql += ', cancelled_at = NOW()'
      break
  }

  sql += ' WHERE id = ?'
  params.push(orderId)

  const result = await query<any>(sql, params)
  return result.affectedRows > 0
}

/**
 * Get exchange rate from settings (LKR to SGD)
 * Uses the same key as the admin currency settings
 */
export const getExchangeRate = async (): Promise<number> => {
  const sql = `SELECT setting_value FROM site_settings WHERE setting_key = 'lkr_to_sgd_rate'`
  const rows = await query<any[]>(sql)
  return rows[0]?.setting_value ? parseFloat(rows[0].setting_value) : 0.004 // Default LKR to SGD rate
}

/**
 * Get shipping cost based on total
 */
export const getShippingCost = async (subtotal: number): Promise<number> => {
  // Check free shipping threshold
  const thresholdResult = await query<any[]>(
    `SELECT setting_value FROM site_settings WHERE setting_key = 'free_shipping_threshold'`
  )
  const threshold = thresholdResult[0]?.setting_value ? parseFloat(thresholdResult[0].setting_value) : 5000

  if (subtotal >= threshold) {
    return 0
  }

  // Get standard shipping cost
  const costResult = await query<any[]>(
    `SELECT setting_value FROM site_settings WHERE setting_key = 'standard_shipping_cost'`
  )
  return costResult[0]?.setting_value ? parseFloat(costResult[0].setting_value) : 350
}

/**
 * Deduct stock for order items (with inventory logging)
 */
export const deductStock = async (
  items: { variant_id: number; quantity: number }[],
  orderId?: number
): Promise<void> => {
  // Import here to avoid circular dependency
  const { logInventoryMovement } = await import('./inventoryModel')

  for (const item of items) {
    // Get current stock before deduction
    const variantResult = await query<any[]>(
      'SELECT stock_quantity FROM product_variants WHERE id = ?',
      [item.variant_id]
    )
    const quantityBefore = variantResult[0]?.stock_quantity || 0

    // Update stock
    await query(
      'UPDATE product_variants SET stock_quantity = stock_quantity - ? WHERE id = ? AND stock_quantity >= ?',
      [item.quantity, item.variant_id, item.quantity]
    )

    // Log the movement
    await logInventoryMovement({
      variant_id: item.variant_id,
      movement_type: 'order',
      quantity_change: -item.quantity,
      quantity_before: quantityBefore,
      quantity_after: quantityBefore - item.quantity,
      reference_type: 'order',
      reference_id: orderId,
      reason: `Stock deducted for order #${orderId}`
    })
  }
}

/**
 * Restore stock for cancelled order (with inventory logging)
 */
export const restoreStock = async (orderId: number, adminId?: number): Promise<void> => {
  // Import here to avoid circular dependency
  const { logInventoryMovement } = await import('./inventoryModel')

  const items = await query<OrderItem[]>(
    'SELECT variant_id, quantity FROM order_items WHERE order_id = ? AND variant_id IS NOT NULL',
    [orderId]
  )

  for (const item of items) {
    if (item.variant_id) {
      // Get current stock before restoration
      const variantResult = await query<any[]>(
        'SELECT stock_quantity FROM product_variants WHERE id = ?',
        [item.variant_id]
      )
      const quantityBefore = variantResult[0]?.stock_quantity || 0

      // Update stock
      await query(
        'UPDATE product_variants SET stock_quantity = stock_quantity + ? WHERE id = ?',
        [item.quantity, item.variant_id]
      )

      // Log the movement
      await logInventoryMovement({
        variant_id: item.variant_id,
        movement_type: 'order_cancel',
        quantity_change: item.quantity,
        quantity_before: quantityBefore,
        quantity_after: quantityBefore + item.quantity,
        reference_type: 'order',
        reference_id: orderId,
        reason: `Stock restored for cancelled order #${orderId}`,
        admin_id: adminId
      })
    }
  }
}

/**
 * Get order by Stripe payment intent ID
 * Used to check if order already exists (prevents duplicates)
 */
export const getOrderByPaymentIntentId = async (paymentIntentId: string): Promise<Order | null> => {
  const sql = 'SELECT * FROM orders WHERE stripe_payment_intent_id = ?'
  const rows = await query<Order[]>(sql, [paymentIntentId])
  return rows[0] || null
}

/**
 * Check stock availability for cart items
 * Returns { available: true } if all items in stock
 * Returns { available: false, outOfStock: [...] } if any items out of stock
 */
export const checkStockAvailability = async (
  items: { variant_id: number; quantity: number; product_name?: string }[]
): Promise<{ available: boolean; outOfStock: { variant_id: number; product_name: string; requested: number; available: number }[] }> => {
  const outOfStock: { variant_id: number; product_name: string; requested: number; available: number }[] = []

  for (const item of items) {
    const result = await query<any[]>(
      `SELECT pv.stock_quantity, p.name as product_name
       FROM product_variants pv
       JOIN products p ON pv.product_id = p.id
       WHERE pv.id = ?`,
      [item.variant_id]
    )

    if (result[0]) {
      const stockQuantity = result[0].stock_quantity || 0
      if (stockQuantity < item.quantity) {
        outOfStock.push({
          variant_id: item.variant_id,
          product_name: item.product_name || result[0].product_name,
          requested: item.quantity,
          available: stockQuantity
        })
      }
    }
  }

  return {
    available: outOfStock.length === 0,
    outOfStock
  }
}

/**
 * Get user details by ID (for webhook order creation)
 */
export const getUserById = async (userId: number): Promise<{ id: number; email: string; full_name: string } | null> => {
  const sql = 'SELECT id, email, full_name FROM users WHERE id = ?'
  const rows = await query<any[]>(sql, [userId])
  return rows[0] || null
}
