import { Request, Response } from 'express'
import { query } from '../config/database'
import {
  getOrCreateCart,
  getCartWithItems,
  addCartItem,
  updateCartItemQuantity,
  removeCartItem,
  clearCart,
  getCartItemById,
  getCartByUserId,
  getCartBySessionId,
  mergeCarts,
  assignCartToUser
} from '../models/cartModel'

// Extend Request to include user from auth middleware
interface AuthRequest extends Request {
  user?: { id: number; email: string }
}

/**
 * Get current cart
 * GET /api/cart
 */
export const getCart = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id || null
    const sessionId = req.headers['x-session-id'] as string || null

    if (!userId && !sessionId) {
      res.status(200).json({
        success: true,
        data: {
          cart: null,
          items: [],
          item_count: 0,
          subtotal: 0
        }
      })
      return
    }

    const cart = await getOrCreateCart(userId, sessionId)
    const cartWithItems = await getCartWithItems(cart.id)

    res.status(200).json({
      success: true,
      data: {
        cart: cartWithItems,
        items: cartWithItems?.items || [],
        item_count: cartWithItems?.item_count || 0,
        subtotal: cartWithItems?.subtotal || 0
      }
    })
  } catch (error) {
    console.error('Error getting cart:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to get cart'
    })
  }
}

/**
 * Add item to cart
 * POST /api/cart/items
 */
export const addToCart = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { product_id, variant_id, quantity = 1 } = req.body
    const userId = req.user?.id || null
    const sessionId = req.headers['x-session-id'] as string || null

    if (!userId && !sessionId) {
      res.status(400).json({
        success: false,
        error: 'Session ID required for guest cart'
      })
      return
    }

    if (!product_id || !variant_id) {
      res.status(400).json({
        success: false,
        error: 'Product ID and Variant ID are required'
      })
      return
    }

    if (quantity < 1) {
      res.status(400).json({
        success: false,
        error: 'Quantity must be at least 1'
      })
      return
    }

    // Verify product and variant exist and are active
    const [variant] = await query<any[]>(`
      SELECT pv.*, p.name as product_name, p.is_active as product_active
      FROM product_variants pv
      JOIN products p ON pv.product_id = p.id
      WHERE pv.id = ? AND pv.product_id = ? AND pv.is_active = TRUE AND p.is_active = TRUE
    `, [variant_id, product_id])

    if (!variant) {
      res.status(404).json({
        success: false,
        error: 'Product variant not found or not available'
      })
      return
    }

    // Check stock
    if (variant.stock_quantity < quantity) {
      res.status(400).json({
        success: false,
        error: `Insufficient stock. Only ${variant.stock_quantity} available.`
      })
      return
    }

    // Get or create cart
    const cart = await getOrCreateCart(userId, sessionId)

    // Add item to cart
    await addCartItem(cart.id, product_id, variant_id, quantity, variant.price)

    // Get updated cart
    const updatedCart = await getCartWithItems(cart.id)

    res.status(200).json({
      success: true,
      message: 'Item added to cart',
      data: {
        cart: updatedCart,
        items: updatedCart?.items || [],
        item_count: updatedCart?.item_count || 0,
        subtotal: updatedCart?.subtotal || 0
      }
    })
  } catch (error) {
    console.error('Error adding to cart:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to add item to cart'
    })
  }
}

/**
 * Update cart item quantity
 * PUT /api/cart/items/:itemId
 */
export const updateCartItem = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { itemId } = req.params
    const { quantity } = req.body
    const userId = req.user?.id || null
    const sessionId = req.headers['x-session-id'] as string || null

    if (!quantity || quantity < 1) {
      res.status(400).json({
        success: false,
        error: 'Quantity must be at least 1'
      })
      return
    }

    // Get cart item
    const cartItem = await getCartItemById(parseInt(itemId))
    if (!cartItem) {
      res.status(404).json({
        success: false,
        error: 'Cart item not found'
      })
      return
    }

    // Verify cart belongs to user/session
    const cart = userId
      ? await getCartByUserId(userId)
      : sessionId
      ? await getCartBySessionId(sessionId)
      : null

    if (!cart || cart.id !== cartItem.cart_id) {
      res.status(403).json({
        success: false,
        error: 'Access denied'
      })
      return
    }

    // Check stock
    const [variant] = await query<any[]>(
      'SELECT stock_quantity FROM product_variants WHERE id = ?',
      [cartItem.variant_id]
    )

    if (!variant || variant.stock_quantity < quantity) {
      res.status(400).json({
        success: false,
        error: `Insufficient stock. Only ${variant?.stock_quantity || 0} available.`
      })
      return
    }

    // Update quantity
    await updateCartItemQuantity(cartItem.id, quantity)

    // Get updated cart
    const updatedCart = await getCartWithItems(cart.id)

    res.status(200).json({
      success: true,
      message: 'Cart updated',
      data: {
        cart: updatedCart,
        items: updatedCart?.items || [],
        item_count: updatedCart?.item_count || 0,
        subtotal: updatedCart?.subtotal || 0
      }
    })
  } catch (error) {
    console.error('Error updating cart item:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to update cart item'
    })
  }
}

/**
 * Remove item from cart
 * DELETE /api/cart/items/:itemId
 */
export const removeFromCart = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { itemId } = req.params
    const userId = req.user?.id || null
    const sessionId = req.headers['x-session-id'] as string || null

    // Get cart item
    const cartItem = await getCartItemById(parseInt(itemId))
    if (!cartItem) {
      res.status(404).json({
        success: false,
        error: 'Cart item not found'
      })
      return
    }

    // Verify cart belongs to user/session
    const cart = userId
      ? await getCartByUserId(userId)
      : sessionId
      ? await getCartBySessionId(sessionId)
      : null

    if (!cart || cart.id !== cartItem.cart_id) {
      res.status(403).json({
        success: false,
        error: 'Access denied'
      })
      return
    }

    // Remove item
    await removeCartItem(cartItem.id)

    // Get updated cart
    const updatedCart = await getCartWithItems(cart.id)

    res.status(200).json({
      success: true,
      message: 'Item removed from cart',
      data: {
        cart: updatedCart,
        items: updatedCart?.items || [],
        item_count: updatedCart?.item_count || 0,
        subtotal: updatedCart?.subtotal || 0
      }
    })
  } catch (error) {
    console.error('Error removing from cart:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to remove item from cart'
    })
  }
}

/**
 * Clear entire cart
 * DELETE /api/cart
 */
export const clearUserCart = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id || null
    const sessionId = req.headers['x-session-id'] as string || null

    const cart = userId
      ? await getCartByUserId(userId)
      : sessionId
      ? await getCartBySessionId(sessionId)
      : null

    if (!cart) {
      res.status(200).json({
        success: true,
        message: 'Cart is already empty',
        data: {
          cart: null,
          items: [],
          item_count: 0,
          subtotal: 0
        }
      })
      return
    }

    await clearCart(cart.id)

    res.status(200).json({
      success: true,
      message: 'Cart cleared',
      data: {
        cart: { ...cart, items: [], item_count: 0, subtotal: 0 },
        items: [],
        item_count: 0,
        subtotal: 0
      }
    })
  } catch (error) {
    console.error('Error clearing cart:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to clear cart'
    })
  }
}

/**
 * Merge guest cart into user cart (called after login)
 * POST /api/cart/merge
 */
export const mergeGuestCart = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id
    const { session_id } = req.body

    if (!userId) {
      res.status(401).json({
        success: false,
        error: 'Authentication required'
      })
      return
    }

    if (!session_id) {
      // No guest cart to merge
      const userCart = await getCartByUserId(userId)
      const cartWithItems = userCart ? await getCartWithItems(userCart.id) : null

      res.status(200).json({
        success: true,
        message: 'No guest cart to merge',
        data: {
          cart: cartWithItems,
          items: cartWithItems?.items || [],
          item_count: cartWithItems?.item_count || 0,
          subtotal: cartWithItems?.subtotal || 0
        }
      })
      return
    }

    // Get guest cart
    const guestCart = await getCartBySessionId(session_id)

    if (!guestCart) {
      // No guest cart found
      const userCart = await getCartByUserId(userId)
      const cartWithItems = userCart ? await getCartWithItems(userCart.id) : null

      res.status(200).json({
        success: true,
        message: 'No guest cart found',
        data: {
          cart: cartWithItems,
          items: cartWithItems?.items || [],
          item_count: cartWithItems?.item_count || 0,
          subtotal: cartWithItems?.subtotal || 0
        }
      })
      return
    }

    // Get or create user cart
    let userCart = await getCartByUserId(userId)

    if (!userCart) {
      // Assign guest cart to user
      await assignCartToUser(guestCart.id, userId)
      userCart = await getCartByUserId(userId)
    } else {
      // Merge guest cart into user cart
      await mergeCarts(guestCart.id, userCart.id)
    }

    const cartWithItems = userCart ? await getCartWithItems(userCart.id) : null

    res.status(200).json({
      success: true,
      message: 'Cart merged successfully',
      data: {
        cart: cartWithItems,
        items: cartWithItems?.items || [],
        item_count: cartWithItems?.item_count || 0,
        subtotal: cartWithItems?.subtotal || 0
      }
    })
  } catch (error) {
    console.error('Error merging carts:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to merge carts'
    })
  }
}

/**
 * Get cart item count (lightweight endpoint for header)
 * GET /api/cart/count
 */
export const getCartCount = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id || null
    const sessionId = req.headers['x-session-id'] as string || null

    if (!userId && !sessionId) {
      res.status(200).json({
        success: true,
        data: { count: 0 }
      })
      return
    }

    const cart = userId
      ? await getCartByUserId(userId)
      : sessionId
      ? await getCartBySessionId(sessionId)
      : null

    if (!cart) {
      res.status(200).json({
        success: true,
        data: { count: 0 }
      })
      return
    }

    const [result] = await query<any[]>(
      'SELECT COALESCE(SUM(quantity), 0) as count FROM cart_items WHERE cart_id = ?',
      [cart.id]
    )

    res.status(200).json({
      success: true,
      data: { count: result.count }
    })
  } catch (error) {
    console.error('Error getting cart count:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to get cart count'
    })
  }
}
