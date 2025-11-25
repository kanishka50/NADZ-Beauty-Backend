import { query } from '../config/database'
import { RowDataPacket, ResultSetHeader } from 'mysql2'

// Types
export interface Review {
  id: number
  product_id: number
  user_id: number
  order_id: number | null
  rating: number
  review_text: string
  reviewer_name: string
  reviewer_email: string
  status: 'pending' | 'approved' | 'rejected'
  is_featured: boolean
  admin_response: string | null
  responded_at: Date | null
  created_at: Date
  updated_at: Date
}

export interface ReviewWithProduct extends Review {
  product_name: string
  product_slug: string
}

export interface CreateReviewInput {
  product_id: number
  user_id: number
  order_id?: number
  rating: number
  review_text: string
  reviewer_name: string
  reviewer_email: string
}

export interface ReviewSummary {
  average_rating: number
  total_reviews: number
  rating_distribution: {
    1: number
    2: number
    3: number
    4: number
    5: number
  }
}

// ==================== PUBLIC REVIEW FUNCTIONS ====================

/**
 * Get approved reviews for a product
 */
export const getProductReviews = async (
  productId: number,
  options: {
    page?: number
    limit?: number
    sort_by?: 'newest' | 'oldest' | 'highest' | 'lowest'
  } = {}
): Promise<{ reviews: Review[]; total: number }> => {
  const { page = 1, limit = 10, sort_by = 'newest' } = options
  const numericLimit = Number(limit) || 10
  const numericOffset = (Number(page) - 1) * numericLimit

  // Get total count
  const countSql = `
    SELECT COUNT(*) as total
    FROM reviews
    WHERE product_id = ? AND status = 'approved'
  `
  const countResult = await query<RowDataPacket[]>(countSql, [productId])
  const total = countResult[0]?.total || 0

  // Determine sort order
  let orderBy = 'created_at DESC'
  switch (sort_by) {
    case 'oldest':
      orderBy = 'created_at ASC'
      break
    case 'highest':
      orderBy = 'rating DESC, created_at DESC'
      break
    case 'lowest':
      orderBy = 'rating ASC, created_at DESC'
      break
  }

  // Get reviews
  const sql = `
    SELECT
      id, product_id, user_id, rating, review_text, reviewer_name,
      status, is_featured, admin_response, responded_at, created_at
    FROM reviews
    WHERE product_id = ? AND status = 'approved'
    ORDER BY is_featured DESC, ${orderBy}
    LIMIT ${numericLimit} OFFSET ${numericOffset}
  `
  const reviews = await query<Review[]>(sql, [productId])

  return { reviews, total }
}

/**
 * Get review summary for a product (average rating, distribution)
 */
export const getProductReviewSummary = async (productId: number): Promise<ReviewSummary> => {
  // Get average and total
  const summarySql = `
    SELECT
      COALESCE(AVG(rating), 0) as average_rating,
      COUNT(*) as total_reviews
    FROM reviews
    WHERE product_id = ? AND status = 'approved'
  `
  const summaryResult = await query<RowDataPacket[]>(summarySql, [productId])

  // Get distribution
  const distributionSql = `
    SELECT
      rating,
      COUNT(*) as count
    FROM reviews
    WHERE product_id = ? AND status = 'approved'
    GROUP BY rating
  `
  const distributionResult = await query<RowDataPacket[]>(distributionSql, [productId])

  const distribution: ReviewSummary['rating_distribution'] = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
  distributionResult.forEach(row => {
    if (row.rating >= 1 && row.rating <= 5) {
      distribution[row.rating as 1 | 2 | 3 | 4 | 5] = row.count
    }
  })

  return {
    average_rating: parseFloat(summaryResult[0]?.average_rating || 0),
    total_reviews: summaryResult[0]?.total_reviews || 0,
    rating_distribution: distribution
  }
}

/**
 * Check if user has already reviewed a product
 */
export const hasUserReviewedProduct = async (userId: number, productId: number): Promise<boolean> => {
  const sql = `
    SELECT id FROM reviews
    WHERE user_id = ? AND product_id = ?
    LIMIT 1
  `
  const result = await query<RowDataPacket[]>(sql, [userId, productId])
  return result.length > 0
}

/**
 * Check if user has purchased the product
 * Allow reviews for any non-cancelled order (pending, processing, shipped, delivered)
 */
export const hasUserPurchasedProduct = async (userId: number, productId: number): Promise<{ purchased: boolean; order_id: number | null }> => {
  const sql = `
    SELECT o.id as order_id, o.order_status, o.created_at
    FROM orders o
    JOIN order_items oi ON o.id = oi.order_id
    JOIN product_variants pv ON oi.variant_id = pv.id
    WHERE o.user_id = ?
      AND pv.product_id = ?
      AND o.order_status != 'cancelled'
    ORDER BY o.created_at DESC
    LIMIT 1
  `
  const result = await query<RowDataPacket[]>(sql, [userId, productId])

  console.log('Purchase check for user:', userId, 'product:', productId, 'result:', result)

  if (result.length > 0) {
    return { purchased: true, order_id: result[0].order_id }
  }
  return { purchased: false, order_id: null }
}

/**
 * Create a new review
 */
export const createReview = async (input: CreateReviewInput): Promise<number> => {
  // Check if user already reviewed this product
  const alreadyReviewed = await hasUserReviewedProduct(input.user_id, input.product_id)
  if (alreadyReviewed) {
    throw new Error('You have already reviewed this product')
  }

  const sql = `
    INSERT INTO reviews (
      product_id, user_id, order_id, rating, review_text,
      reviewer_name, reviewer_email, status, created_at, updated_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', NOW(), NOW())
  `
  const result = await query<ResultSetHeader>(sql, [
    input.product_id,
    input.user_id,
    input.order_id || null,
    input.rating,
    input.review_text,
    input.reviewer_name,
    input.reviewer_email
  ])

  return result.insertId
}

/**
 * Get user's review for a product
 */
export const getUserReviewForProduct = async (userId: number, productId: number): Promise<Review | null> => {
  const sql = `
    SELECT * FROM reviews
    WHERE user_id = ? AND product_id = ?
    LIMIT 1
  `
  const result = await query<Review[]>(sql, [userId, productId])
  return result.length > 0 ? result[0] : null
}

// ==================== ADMIN REVIEW FUNCTIONS ====================

/**
 * Get all reviews with filtering and pagination (admin)
 */
export const getAllReviews = async (
  options: {
    product_id?: number
    user_id?: number
    status?: 'pending' | 'approved' | 'rejected'
    rating?: number
    search?: string
    page?: number
    limit?: number
  } = {}
): Promise<{ reviews: ReviewWithProduct[]; total: number }> => {
  const { product_id, user_id, status, rating, search, page = 1, limit = 20 } = options
  const numericLimit = Number(limit) || 20
  const numericOffset = (Number(page) - 1) * numericLimit

  let whereConditions: string[] = []
  let params: any[] = []

  if (product_id) {
    whereConditions.push('r.product_id = ?')
    params.push(product_id)
  }

  if (user_id) {
    whereConditions.push('r.user_id = ?')
    params.push(user_id)
  }

  if (status) {
    whereConditions.push('r.status = ?')
    params.push(status)
  }

  if (rating) {
    whereConditions.push('r.rating = ?')
    params.push(rating)
  }

  if (search) {
    whereConditions.push('(r.review_text LIKE ? OR r.reviewer_name LIKE ? OR p.name LIKE ?)')
    const searchTerm = `%${search}%`
    params.push(searchTerm, searchTerm, searchTerm)
  }

  const whereClause = whereConditions.length > 0 ? `WHERE ${whereConditions.join(' AND ')}` : ''

  // Get count
  const countSql = `
    SELECT COUNT(*) as total
    FROM reviews r
    JOIN products p ON r.product_id = p.id
    ${whereClause}
  `
  const countResult = await query<RowDataPacket[]>(countSql, params)
  const total = countResult[0]?.total || 0

  // Get reviews
  const sql = `
    SELECT
      r.*,
      p.name as product_name,
      p.slug as product_slug
    FROM reviews r
    JOIN products p ON r.product_id = p.id
    ${whereClause}
    ORDER BY r.created_at DESC
    LIMIT ${numericLimit} OFFSET ${numericOffset}
  `
  const reviews = await query<ReviewWithProduct[]>(sql, params)

  return { reviews, total }
}

/**
 * Get review by ID
 */
export const getReviewById = async (reviewId: number): Promise<ReviewWithProduct | null> => {
  const sql = `
    SELECT
      r.*,
      p.name as product_name,
      p.slug as product_slug
    FROM reviews r
    JOIN products p ON r.product_id = p.id
    WHERE r.id = ?
    LIMIT 1
  `
  const result = await query<ReviewWithProduct[]>(sql, [reviewId])
  return result.length > 0 ? result[0] : null
}

/**
 * Update review status (approve/reject)
 */
export const updateReviewStatus = async (
  reviewId: number,
  status: 'approved' | 'rejected'
): Promise<void> => {
  const sql = `
    UPDATE reviews
    SET status = ?, updated_at = NOW()
    WHERE id = ?
  `
  await query(sql, [status, reviewId])
}

/**
 * Add admin response to review
 */
export const addAdminResponse = async (
  reviewId: number,
  response: string
): Promise<void> => {
  const sql = `
    UPDATE reviews
    SET admin_response = ?, responded_at = NOW(), updated_at = NOW()
    WHERE id = ?
  `
  await query(sql, [response, reviewId])
}

/**
 * Toggle featured status
 */
export const toggleFeaturedReview = async (reviewId: number): Promise<boolean> => {
  // First get current status
  const currentSql = `SELECT is_featured FROM reviews WHERE id = ?`
  const current = await query<RowDataPacket[]>(currentSql, [reviewId])

  if (current.length === 0) {
    throw new Error('Review not found')
  }

  const newStatus = !current[0].is_featured

  const sql = `
    UPDATE reviews
    SET is_featured = ?, updated_at = NOW()
    WHERE id = ?
  `
  await query(sql, [newStatus, reviewId])

  return newStatus
}

/**
 * Delete review
 */
export const deleteReview = async (reviewId: number): Promise<void> => {
  const sql = `DELETE FROM reviews WHERE id = ?`
  await query(sql, [reviewId])
}

/**
 * Get review statistics (for admin dashboard)
 */
export const getReviewStats = async (): Promise<{
  total: number
  pending: number
  approved: number
  rejected: number
  average_rating: number
}> => {
  const sql = `
    SELECT
      COUNT(*) as total,
      SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending,
      SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) as approved,
      SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) as rejected,
      COALESCE(AVG(CASE WHEN status = 'approved' THEN rating ELSE NULL END), 0) as average_rating
    FROM reviews
  `
  const result = await query<RowDataPacket[]>(sql)

  return {
    total: result[0]?.total || 0,
    pending: result[0]?.pending || 0,
    approved: result[0]?.approved || 0,
    rejected: result[0]?.rejected || 0,
    average_rating: parseFloat(result[0]?.average_rating || 0)
  }
}
