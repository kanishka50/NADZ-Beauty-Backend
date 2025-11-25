import { Router } from 'express'
import {
  getCart,
  addToCart,
  updateCartItem,
  removeFromCart,
  clearUserCart,
  mergeGuestCart,
  getCartCount
} from '../controllers/cartController'
import { optionalAuth } from '../middleware/optionalAuth'

const router = Router()

// All cart routes use optional auth (works for both guests and logged-in users)
router.use(optionalAuth)

// Get current cart
router.get('/', getCart)

// Get cart item count (lightweight)
router.get('/count', getCartCount)

// Add item to cart
router.post('/items', addToCart)

// Update cart item quantity
router.put('/items/:itemId', updateCartItem)

// Remove item from cart
router.delete('/items/:itemId', removeFromCart)

// Clear entire cart
router.delete('/', clearUserCart)

// Merge guest cart (requires auth)
router.post('/merge', mergeGuestCart)

export default router
