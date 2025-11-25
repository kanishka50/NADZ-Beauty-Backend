import { Router } from 'express'
import {
  getWishlist,
  getWishlistIds,
  addToWishlistHandler,
  removeFromWishlistHandler,
  toggleWishlist,
  clearWishlistHandler,
  getWishlistCountHandler
} from '../controllers/wishlistController'
import { optionalAuth } from '../middleware/optionalAuth'
import { authenticate } from '../middleware/auth'

const router = Router()

// Routes that work with optional auth (return empty for guests)
router.get('/ids', optionalAuth, getWishlistIds)
router.get('/count', optionalAuth, getWishlistCountHandler)

// Routes that require authentication
router.get('/', authenticate, getWishlist)
router.post('/', authenticate, addToWishlistHandler)
router.post('/toggle', authenticate, toggleWishlist)
router.delete('/:productId', authenticate, removeFromWishlistHandler)
router.delete('/', authenticate, clearWishlistHandler)

export default router
