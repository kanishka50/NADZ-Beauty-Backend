import { query, rawQuery } from '../config/database'
import { RowDataPacket, ResultSetHeader } from 'mysql2'

export interface Cart {
  id: number
  user_id: number | null
  session_id: string | null
  status: 'active' | 'merged' | 'converted' | 'abandoned'
  expires_at: Date | null
  created_at: Date
  updated_at: Date
}

export interface CartItem {
  id: number
  cart_id: number
  product_id: number
  variant_id: number
  quantity: number
  price_at_add: number
  created_at: Date
  updated_at: Date
}

export interface CartItemWithDetails extends CartItem {
  product_name: string
  product_slug: string
  brand_name: string | null
  variant_sku: string
  variant_price: number
  variant_compare_price: number | null
  variant_stock: number
  variant_attributes: string | null
}

export interface CartWithItems extends Cart {
  items: CartItemWithDetails[]
  item_count: number
  subtotal: number
}

/**
 * Create a new cart
 */
export const createCart = async (
  userId: number | null,
  sessionId: string | null
): Promise<number> => {
  const sql = `
    INSERT INTO carts (user_id, session_id, status, expires_at, created_at, updated_at)
    VALUES (?, ?, 'active', DATE_ADD(NOW(), INTERVAL 30 DAY), NOW(), NOW())
  `
  const result = await query<ResultSetHeader>(sql, [userId, sessionId])
  return result.insertId
}

/**
 * Get cart by user ID
 */
export const getCartByUserId = async (userId: number): Promise<Cart | null> => {
  const sql = `
    SELECT * FROM carts
    WHERE user_id = ? AND status = 'active'
    ORDER BY created_at DESC
    LIMIT 1
  `
  const result = await rawQuery<RowDataPacket[]>(sql, [userId])
  return result.length > 0 ? (result[0] as Cart) : null
}

/**
 * Get cart by session ID
 */
export const getCartBySessionId = async (sessionId: string): Promise<Cart | null> => {
  const sql = `
    SELECT * FROM carts
    WHERE session_id = ? AND status = 'active' AND user_id IS NULL
    ORDER BY created_at DESC
    LIMIT 1
  `
  const result = await rawQuery<RowDataPacket[]>(sql, [sessionId])
  return result.length > 0 ? (result[0] as Cart) : null
}

/**
 * Get cart by ID
 */
export const getCartById = async (cartId: number): Promise<Cart | null> => {
  const sql = `SELECT * FROM carts WHERE id = ?`
  const result = await query<RowDataPacket[]>(sql, [cartId])
  return result.length > 0 ? (result[0] as Cart) : null
}

/**
 * Get cart items with product details
 */
export const getCartItemsWithDetails = async (cartId: number): Promise<CartItemWithDetails[]> => {
  const sql = `
    SELECT
      ci.*,
      p.name as product_name,
      p.slug as product_slug,
      b.name as brand_name,
      pv.sku as variant_sku,
      pv.price as variant_price,
      pv.compare_at_price as variant_compare_price,
      pv.stock_quantity as variant_stock,
      NULL as variant_attributes
    FROM cart_items ci
    JOIN products p ON ci.product_id = p.id
    JOIN product_variants pv ON ci.variant_id = pv.id
    LEFT JOIN brands b ON p.brand_id = b.id
    WHERE ci.cart_id = ?
    ORDER BY ci.created_at ASC
  `
  return await query<CartItemWithDetails[]>(sql, [cartId])
}

/**
 * Get full cart with items
 */
export const getCartWithItems = async (cartId: number): Promise<CartWithItems | null> => {
  const cart = await getCartById(cartId)
  if (!cart) return null

  const items = await getCartItemsWithDetails(cartId)

  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0)
  const subtotal = items.reduce((sum, item) => sum + (item.variant_price * item.quantity), 0)

  return {
    ...cart,
    items,
    item_count: itemCount,
    subtotal
  }
}

/**
 * Add item to cart
 */
export const addCartItem = async (
  cartId: number,
  productId: number,
  variantId: number,
  quantity: number,
  price: number
): Promise<number> => {
  // Try to update if item exists, otherwise insert
  const checkSql = `SELECT id, quantity FROM cart_items WHERE cart_id = ? AND variant_id = ?`
  const existing = await query<RowDataPacket[]>(checkSql, [cartId, variantId])

  if (existing.length > 0) {
    // Update quantity
    const newQuantity = existing[0].quantity + quantity
    const updateSql = `UPDATE cart_items SET quantity = ?, updated_at = NOW() WHERE id = ?`
    await query(updateSql, [newQuantity, existing[0].id])
    return existing[0].id
  } else {
    // Insert new item
    const insertSql = `
      INSERT INTO cart_items (cart_id, product_id, variant_id, quantity, price_at_add, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, NOW(), NOW())
    `
    const result = await query<ResultSetHeader>(insertSql, [cartId, productId, variantId, quantity, price])
    return result.insertId
  }
}

/**
 * Update cart item quantity
 */
export const updateCartItemQuantity = async (
  itemId: number,
  quantity: number
): Promise<void> => {
  const sql = `UPDATE cart_items SET quantity = ?, updated_at = NOW() WHERE id = ?`
  await query(sql, [quantity, itemId])
}

/**
 * Remove cart item
 */
export const removeCartItem = async (itemId: number): Promise<void> => {
  const sql = `DELETE FROM cart_items WHERE id = ?`
  await query(sql, [itemId])
}

/**
 * Clear cart (remove all items)
 */
export const clearCart = async (cartId: number): Promise<void> => {
  const sql = `DELETE FROM cart_items WHERE cart_id = ?`
  await query(sql, [cartId])
}

/**
 * Get cart item by ID
 */
export const getCartItemById = async (itemId: number): Promise<CartItem | null> => {
  const sql = `SELECT * FROM cart_items WHERE id = ?`
  const result = await query<RowDataPacket[]>(sql, [itemId])
  return result.length > 0 ? (result[0] as CartItem) : null
}

/**
 * Merge guest cart into user cart
 */
export const mergeCarts = async (
  guestCartId: number,
  userCartId: number
): Promise<void> => {
  // Get guest cart items
  const guestItems = await query<CartItem[]>(
    'SELECT * FROM cart_items WHERE cart_id = ?',
    [guestCartId]
  )

  for (const item of guestItems) {
    // Check if item exists in user cart
    const existingItem = await query<RowDataPacket[]>(
      'SELECT id, quantity FROM cart_items WHERE cart_id = ? AND variant_id = ?',
      [userCartId, item.variant_id]
    )

    if (existingItem.length > 0) {
      // Update quantity (add guest quantity to existing)
      await query(
        'UPDATE cart_items SET quantity = quantity + ?, updated_at = NOW() WHERE id = ?',
        [item.quantity, existingItem[0].id]
      )
    } else {
      // Move item to user cart
      await query(
        'UPDATE cart_items SET cart_id = ?, updated_at = NOW() WHERE id = ?',
        [userCartId, item.id]
      )
    }
  }

  // Mark guest cart as merged
  await query(
    "UPDATE carts SET status = 'merged', updated_at = NOW() WHERE id = ?",
    [guestCartId]
  )
}

/**
 * Assign guest cart to user (when user logs in)
 */
export const assignCartToUser = async (
  cartId: number,
  userId: number
): Promise<void> => {
  const sql = `UPDATE carts SET user_id = ?, session_id = NULL, updated_at = NOW() WHERE id = ?`
  await query(sql, [userId, cartId])
}

/**
 * Update cart status
 */
export const updateCartStatus = async (
  cartId: number,
  status: Cart['status']
): Promise<void> => {
  const sql = `UPDATE carts SET status = ?, updated_at = NOW() WHERE id = ?`
  await query(sql, [status, cartId])
}

/**
 * Get or create cart for user/session
 */
export const getOrCreateCart = async (
  userId: number | null,
  sessionId: string | null
): Promise<Cart> => {
  let cart: Cart | null = null

  if (userId) {
    cart = await getCartByUserId(userId)
  } else if (sessionId) {
    cart = await getCartBySessionId(sessionId)
  }

  if (!cart) {
    const cartId = await createCart(userId, sessionId)
    cart = await getCartById(cartId)
  }

  return cart!
}
