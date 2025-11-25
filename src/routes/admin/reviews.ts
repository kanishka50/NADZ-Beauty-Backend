import { Router, Response } from 'express'
import { authenticate, isAdmin } from '../../middleware/auth'
import { AuthRequest } from '../../types'
import { successResponse, errorResponse } from '../../utils/response'
import {
  getAllReviews,
  getReviewById,
  updateReviewStatus,
  addAdminResponse,
  toggleFeaturedReview,
  deleteReview,
  getReviewStats
} from '../../models/reviewModel'

const router = Router()

// All routes require admin authentication
router.use(authenticate, isAdmin)

/**
 * Get review statistics
 * GET /api/admin/reviews/stats
 */
router.get('/stats', async (_req: AuthRequest, res: Response) => {
  try {
    const stats = await getReviewStats()
    successResponse(res, stats)
  } catch (error) {
    console.error('Error getting review stats:', error)
    errorResponse(res, 'Failed to get review statistics', 500)
  }
})

/**
 * Get all reviews with filtering
 * GET /api/admin/reviews
 */
router.get('/', async (req: AuthRequest, res: Response) => {
  try {
    const {
      product_id,
      user_id,
      status,
      rating,
      search,
      page = '1',
      limit = '20'
    } = req.query

    const result = await getAllReviews({
      product_id: product_id ? parseInt(product_id as string) : undefined,
      user_id: user_id ? parseInt(user_id as string) : undefined,
      status: status as 'pending' | 'approved' | 'rejected' | undefined,
      rating: rating ? parseInt(rating as string) : undefined,
      search: search as string,
      page: parseInt(page as string),
      limit: parseInt(limit as string)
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
    console.error('Error getting reviews:', error)
    errorResponse(res, 'Failed to get reviews', 500)
  }
})

/**
 * Get single review by ID
 * GET /api/admin/reviews/:id
 */
router.get('/:id', async (req: AuthRequest, res: Response) => {
  try {
    const reviewId = parseInt(req.params.id)

    if (!reviewId || isNaN(reviewId)) {
      return errorResponse(res, 'Invalid review ID', 400)
    }

    const review = await getReviewById(reviewId)

    if (!review) {
      return errorResponse(res, 'Review not found', 404)
    }

    successResponse(res, review)
  } catch (error) {
    console.error('Error getting review:', error)
    errorResponse(res, 'Failed to get review', 500)
  }
})

/**
 * Approve a review
 * PUT /api/admin/reviews/:id/approve
 */
router.put('/:id/approve', async (req: AuthRequest, res: Response) => {
  try {
    const reviewId = parseInt(req.params.id)

    if (!reviewId || isNaN(reviewId)) {
      return errorResponse(res, 'Invalid review ID', 400)
    }

    const review = await getReviewById(reviewId)
    if (!review) {
      return errorResponse(res, 'Review not found', 404)
    }

    await updateReviewStatus(reviewId, 'approved')

    successResponse(res, { id: reviewId, status: 'approved' }, 'Review approved successfully')
  } catch (error) {
    console.error('Error approving review:', error)
    errorResponse(res, 'Failed to approve review', 500)
  }
})

/**
 * Reject a review
 * PUT /api/admin/reviews/:id/reject
 */
router.put('/:id/reject', async (req: AuthRequest, res: Response) => {
  try {
    const reviewId = parseInt(req.params.id)

    if (!reviewId || isNaN(reviewId)) {
      return errorResponse(res, 'Invalid review ID', 400)
    }

    const review = await getReviewById(reviewId)
    if (!review) {
      return errorResponse(res, 'Review not found', 404)
    }

    await updateReviewStatus(reviewId, 'rejected')

    successResponse(res, { id: reviewId, status: 'rejected' }, 'Review rejected successfully')
  } catch (error) {
    console.error('Error rejecting review:', error)
    errorResponse(res, 'Failed to reject review', 500)
  }
})

/**
 * Add admin response to a review
 * POST /api/admin/reviews/:id/respond
 */
router.post('/:id/respond', async (req: AuthRequest, res: Response) => {
  try {
    const reviewId = parseInt(req.params.id)
    const { response } = req.body

    if (!reviewId || isNaN(reviewId)) {
      return errorResponse(res, 'Invalid review ID', 400)
    }

    if (!response || response.trim().length === 0) {
      return errorResponse(res, 'Response text is required', 400)
    }

    const review = await getReviewById(reviewId)
    if (!review) {
      return errorResponse(res, 'Review not found', 404)
    }

    await addAdminResponse(reviewId, response.trim())

    successResponse(res, { id: reviewId }, 'Response added successfully')
  } catch (error) {
    console.error('Error adding response:', error)
    errorResponse(res, 'Failed to add response', 500)
  }
})

/**
 * Toggle featured status
 * PUT /api/admin/reviews/:id/toggle-featured
 */
router.put('/:id/toggle-featured', async (req: AuthRequest, res: Response) => {
  try {
    const reviewId = parseInt(req.params.id)

    if (!reviewId || isNaN(reviewId)) {
      return errorResponse(res, 'Invalid review ID', 400)
    }

    const newStatus = await toggleFeaturedReview(reviewId)

    successResponse(res, {
      id: reviewId,
      is_featured: newStatus
    }, `Review ${newStatus ? 'marked as featured' : 'unmarked as featured'}`)
  } catch (error: any) {
    console.error('Error toggling featured:', error)
    errorResponse(res, error.message || 'Failed to toggle featured status', 500)
  }
})

/**
 * Delete a review
 * DELETE /api/admin/reviews/:id
 */
router.delete('/:id', async (req: AuthRequest, res: Response) => {
  try {
    const reviewId = parseInt(req.params.id)

    if (!reviewId || isNaN(reviewId)) {
      return errorResponse(res, 'Invalid review ID', 400)
    }

    const review = await getReviewById(reviewId)
    if (!review) {
      return errorResponse(res, 'Review not found', 404)
    }

    await deleteReview(reviewId)

    successResponse(res, { id: reviewId }, 'Review deleted successfully')
  } catch (error) {
    console.error('Error deleting review:', error)
    errorResponse(res, 'Failed to delete review', 500)
  }
})

export default router
