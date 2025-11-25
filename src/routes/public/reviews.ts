import { Router, Request, Response } from 'express'
import { authenticate, isCustomer } from '../../middleware/auth'
import { AuthRequest } from '../../types'
import { successResponse, errorResponse } from '../../utils/response'
import {
  getProductReviews,
  getProductReviewSummary,
  createReview,
  hasUserReviewedProduct,
  hasUserPurchasedProduct,
  getUserReviewForProduct
} from '../../models/reviewModel'
import { findUserById } from '../../models/userModel'

const router = Router()

/**
 * Get reviews for a product
 * GET /api/reviews/product/:productId
 */
router.get('/product/:productId', async (req: Request, res: Response) => {
  try {
    const productId = parseInt(req.params.productId)

    if (!productId || isNaN(productId)) {
      return errorResponse(res, 'Invalid product ID', 400)
    }

    const { page = '1', limit = '10', sort_by = 'newest' } = req.query

    const result = await getProductReviews(productId, {
      page: parseInt(page as string),
      limit: parseInt(limit as string),
      sort_by: sort_by as 'newest' | 'oldest' | 'highest' | 'lowest'
    })

    successResponse(res, {
      reviews: result.reviews,
      pagination: {
        page: parseInt(page as string),
        limit: parseInt(limit as string),
        total: result.total,
        totalPages: Math.ceil(result.total / parseInt(limit as string))
      }
    })
  } catch (error) {
    console.error('Error getting product reviews:', error)
    errorResponse(res, 'Failed to get reviews', 500)
  }
})

/**
 * Get review summary for a product (rating average, distribution)
 * GET /api/reviews/product/:productId/summary
 */
router.get('/product/:productId/summary', async (req: Request, res: Response) => {
  try {
    const productId = parseInt(req.params.productId)

    if (!productId || isNaN(productId)) {
      return errorResponse(res, 'Invalid product ID', 400)
    }

    const summary = await getProductReviewSummary(productId)
    successResponse(res, summary)
  } catch (error) {
    console.error('Error getting review summary:', error)
    errorResponse(res, 'Failed to get review summary', 500)
  }
})

/**
 * Check if current user can review a product
 * GET /api/reviews/product/:productId/can-review
 */
router.get('/product/:productId/can-review', authenticate, isCustomer, async (req: AuthRequest, res: Response) => {
  try {
    const productId = parseInt(req.params.productId)
    const userId = req.user!.id

    if (!productId || isNaN(productId)) {
      return errorResponse(res, 'Invalid product ID', 400)
    }

    // Check if already reviewed
    const alreadyReviewed = await hasUserReviewedProduct(userId, productId)

    // Check if purchased
    const purchaseInfo = await hasUserPurchasedProduct(userId, productId)

    // Get existing review if any
    const existingReview = await getUserReviewForProduct(userId, productId)

    successResponse(res, {
      can_review: !alreadyReviewed && purchaseInfo.purchased,
      has_reviewed: alreadyReviewed,
      has_purchased: purchaseInfo.purchased,
      order_id: purchaseInfo.order_id,
      existing_review: existingReview
    })
  } catch (error) {
    console.error('Error checking review eligibility:', error)
    errorResponse(res, 'Failed to check review eligibility', 500)
  }
})

/**
 * Submit a review
 * POST /api/reviews
 */
router.post('/', authenticate, isCustomer, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id
    const { product_id, rating, review_text } = req.body

    // Validation
    if (!product_id || !rating || !review_text) {
      return errorResponse(res, 'product_id, rating, and review_text are required', 400)
    }

    if (rating < 1 || rating > 5) {
      return errorResponse(res, 'Rating must be between 1 and 5', 400)
    }

    if (review_text.length < 10) {
      return errorResponse(res, 'Review must be at least 10 characters long', 400)
    }

    if (review_text.length > 2000) {
      return errorResponse(res, 'Review must be less than 2000 characters', 400)
    }

    // Check if user has purchased the product
    const purchaseInfo = await hasUserPurchasedProduct(userId, product_id)
    if (!purchaseInfo.purchased) {
      return errorResponse(res, 'You can only review products you have purchased', 403)
    }

    // Get user info
    const user = await findUserById(userId)
    if (!user) {
      return errorResponse(res, 'User not found', 404)
    }

    // Create the review
    const reviewId = await createReview({
      product_id,
      user_id: userId,
      order_id: purchaseInfo.order_id || undefined,
      rating,
      review_text,
      reviewer_name: user.full_name,
      reviewer_email: user.email
    })

    successResponse(res, {
      id: reviewId,
      message: 'Review submitted successfully. It will be visible after approval.'
    }, 'Review submitted successfully')
  } catch (error: any) {
    console.error('Error creating review:', error)
    errorResponse(res, error.message || 'Failed to submit review', 400)
  }
})

export default router
