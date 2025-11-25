import { Response } from 'express'
import { AuthRequest } from '../types'
import {
  addToWishlist,
  removeFromWishlist,
  getWishlistByUserId,
  getWishlistCount,
  getWishlistProductIds,
  isInWishlist,
  clearWishlist
} from '../models/wishlistModel'
import { query } from '../config/database'

/**
 * Get user's wishlist
 * GET /api/wishlist
 */
export const getWishlist = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id

    if (!userId) {
      res.status(401).json({
        success: false,
        error: 'Authentication required'
      })
      return
    }

    const items = await getWishlistByUserId(userId)
    const count = items.length

    res.status(200).json({
      success: true,
      data: {
        items,
        count
      }
    })
  } catch (error) {
    console.error('Error getting wishlist:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to get wishlist'
    })
  }
}

/**
 * Get wishlist product IDs (for quick check on product pages)
 * GET /api/wishlist/ids
 */
export const getWishlistIds = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id

    if (!userId) {
      res.status(200).json({
        success: true,
        data: { product_ids: [], count: 0 }
      })
      return
    }

    const productIds = await getWishlistProductIds(userId)

    res.status(200).json({
      success: true,
      data: { product_ids: productIds, count: productIds.length }
    })
  } catch (error) {
    console.error('Error getting wishlist IDs:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to get wishlist IDs'
    })
  }
}

/**
 * Add product to wishlist
 * POST /api/wishlist
 */
export const addToWishlistHandler = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id
    const { product_id } = req.body

    if (!userId) {
      res.status(401).json({
        success: false,
        error: 'Please login to add items to your wishlist'
      })
      return
    }

    if (!product_id) {
      res.status(400).json({
        success: false,
        error: 'Product ID is required'
      })
      return
    }

    // Verify product exists and is active
    const [product] = await query<any[]>(
      'SELECT id, name FROM products WHERE id = ? AND is_active = TRUE',
      [product_id]
    )

    if (!product) {
      res.status(404).json({
        success: false,
        error: 'Product not found or not available'
      })
      return
    }

    // Check if already in wishlist
    const alreadyExists = await isInWishlist(userId, product_id)

    if (alreadyExists) {
      res.status(200).json({
        success: true,
        message: 'Product is already in your wishlist',
        data: { in_wishlist: true }
      })
      return
    }

    // Add to wishlist
    await addToWishlist(userId, product_id)
    const count = await getWishlistCount(userId)

    res.status(200).json({
      success: true,
      message: 'Product added to wishlist',
      data: {
        in_wishlist: true,
        count
      }
    })
  } catch (error) {
    console.error('Error adding to wishlist:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to add product to wishlist'
    })
  }
}

/**
 * Remove product from wishlist
 * DELETE /api/wishlist/:productId
 */
export const removeFromWishlistHandler = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id
    const { productId } = req.params

    if (!userId) {
      res.status(401).json({
        success: false,
        error: 'Authentication required'
      })
      return
    }

    const removed = await removeFromWishlist(userId, parseInt(productId))

    if (!removed) {
      res.status(404).json({
        success: false,
        error: 'Product not found in wishlist'
      })
      return
    }

    const count = await getWishlistCount(userId)

    res.status(200).json({
      success: true,
      message: 'Product removed from wishlist',
      data: {
        in_wishlist: false,
        count
      }
    })
  } catch (error) {
    console.error('Error removing from wishlist:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to remove product from wishlist'
    })
  }
}

/**
 * Toggle wishlist (add if not in, remove if in)
 * POST /api/wishlist/toggle
 */
export const toggleWishlist = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id
    const { product_id } = req.body

    if (!userId) {
      res.status(401).json({
        success: false,
        error: 'Please login to manage your wishlist'
      })
      return
    }

    if (!product_id) {
      res.status(400).json({
        success: false,
        error: 'Product ID is required'
      })
      return
    }

    const inWishlist = await isInWishlist(userId, product_id)

    if (inWishlist) {
      // Remove from wishlist
      await removeFromWishlist(userId, product_id)
      const count = await getWishlistCount(userId)

      res.status(200).json({
        success: true,
        message: 'Product removed from wishlist',
        data: {
          action: 'removed',
          in_wishlist: false,
          count
        }
      })
    } else {
      // Verify product exists
      const [product] = await query<any[]>(
        'SELECT id FROM products WHERE id = ? AND is_active = TRUE',
        [product_id]
      )

      if (!product) {
        res.status(404).json({
          success: false,
          error: 'Product not found or not available'
        })
        return
      }

      // Add to wishlist
      await addToWishlist(userId, product_id)
      const count = await getWishlistCount(userId)

      res.status(200).json({
        success: true,
        message: 'Product added to wishlist',
        data: {
          action: 'added',
          in_wishlist: true,
          count
        }
      })
    }
  } catch (error) {
    console.error('Error toggling wishlist:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to update wishlist'
    })
  }
}

/**
 * Clear entire wishlist
 * DELETE /api/wishlist
 */
export const clearWishlistHandler = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id

    if (!userId) {
      res.status(401).json({
        success: false,
        error: 'Authentication required'
      })
      return
    }

    await clearWishlist(userId)

    res.status(200).json({
      success: true,
      message: 'Wishlist cleared',
      data: {
        items: [],
        count: 0
      }
    })
  } catch (error) {
    console.error('Error clearing wishlist:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to clear wishlist'
    })
  }
}

/**
 * Get wishlist count only
 * GET /api/wishlist/count
 */
export const getWishlistCountHandler = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id

    if (!userId) {
      res.status(200).json({
        success: true,
        data: { count: 0 }
      })
      return
    }

    const count = await getWishlistCount(userId)

    res.status(200).json({
      success: true,
      data: { count }
    })
  } catch (error) {
    console.error('Error getting wishlist count:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to get wishlist count'
    })
  }
}
