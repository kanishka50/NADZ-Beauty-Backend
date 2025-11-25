import { Router } from 'express'
import { getOrders, getOrderDetails } from '../controllers/checkoutController'
import { authenticate } from '../middleware/auth'

const router = Router()

// All routes require authentication
router.get('/', authenticate, getOrders)
router.get('/:orderNumber', authenticate, getOrderDetails)

export default router
