import { query } from '../config/database'

export interface WishlistItem {
  id: number
  user_id: number
  product_id: number
  created_at: Date
}

export interface WishlistItemWithProduct extends WishlistItem {
  product_name: string
  product_slug: string
  product_sku: string
  brand_name: string | null
  category_name: string | null
  min_price: number | null
  max_price: number | null
  primary_image: string | null
  is_active: boolean
  total_stock: number
  variant_id: number | null
}

/**
 * Add product to user's wishlist
 */
export const addToWishlist = async (userId: number, productId: number): Promise<number> => {
  const sql = `
    INSERT INTO wishlist (user_id, product_id)
    VALUES (?, ?)
    ON DUPLICATE KEY UPDATE id = id
  `
  const result = await query<any>(sql, [userId, productId])
  return result.insertId || 0
}

/**
 * Remove product from user's wishlist
 */
export const removeFromWishlist = async (userId: number, productId: number): Promise<boolean> => {
  const sql = 'DELETE FROM wishlist WHERE user_id = ? AND product_id = ?'
  const result = await query<any>(sql, [userId, productId])
  return result.affectedRows > 0
}

/**
 * Check if product is in user's wishlist
 */
export const isInWishlist = async (userId: number, productId: number): Promise<boolean> => {
  const sql = 'SELECT id FROM wishlist WHERE user_id = ? AND product_id = ?'
  const rows = await query<any[]>(sql, [userId, productId])
  return rows.length > 0
}

/**
 * Get user's wishlist with product details
 */
export const getWishlistByUserId = async (userId: number): Promise<WishlistItemWithProduct[]> => {
  const sql = `
    SELECT
      w.id,
      w.user_id,
      w.product_id,
      w.created_at,
      p.name as product_name,
      p.slug as product_slug,
      p.sku as product_sku,
      b.name as brand_name,
      c.name as category_name,
      (SELECT MIN(pv.price) FROM product_variants pv WHERE pv.product_id = p.id AND pv.is_active = TRUE) as min_price,
      (SELECT MAX(pv.price) FROM product_variants pv WHERE pv.product_id = p.id AND pv.is_active = TRUE) as max_price,
      (SELECT pi.image_path FROM product_images pi WHERE pi.product_id = p.id AND pi.is_primary = TRUE LIMIT 1) as primary_image,
      p.is_active,
      COALESCE((SELECT SUM(pv.stock_quantity) FROM product_variants pv WHERE pv.product_id = p.id AND pv.is_active = TRUE), 0) as total_stock,
      (SELECT pv.id FROM product_variants pv WHERE pv.product_id = p.id AND pv.is_active = TRUE ORDER BY pv.position LIMIT 1) as variant_id
    FROM wishlist w
    JOIN products p ON w.product_id = p.id
    LEFT JOIN brands b ON p.brand_id = b.id
    LEFT JOIN categories c ON p.category_id = c.id
    WHERE w.user_id = ?
    ORDER BY w.created_at DESC
  `
  return await query<WishlistItemWithProduct[]>(sql, [userId])
}

/**
 * Get wishlist item count for user
 */
export const getWishlistCount = async (userId: number): Promise<number> => {
  const sql = 'SELECT COUNT(*) as count FROM wishlist WHERE user_id = ?'
  const [result] = await query<any[]>(sql, [userId])
  return result.count
}

/**
 * Get wishlist product IDs for user (for quick lookup)
 */
export const getWishlistProductIds = async (userId: number): Promise<number[]> => {
  const sql = 'SELECT product_id FROM wishlist WHERE user_id = ?'
  const rows = await query<any[]>(sql, [userId])
  return rows.map(row => row.product_id)
}

/**
 * Clear user's wishlist
 */
export const clearWishlist = async (userId: number): Promise<boolean> => {
  const sql = 'DELETE FROM wishlist WHERE user_id = ?'
  const result = await query<any>(sql, [userId])
  return result.affectedRows > 0
}

/**
 * Move item from wishlist to cart (helper - just removes from wishlist)
 */
export const removeFromWishlistById = async (wishlistId: number, userId: number): Promise<boolean> => {
  const sql = 'DELETE FROM wishlist WHERE id = ? AND user_id = ?'
  const result = await query<any>(sql, [wishlistId, userId])
  return result.affectedRows > 0
}
