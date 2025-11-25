import { Router } from 'express'
import { authenticate, isAdmin } from '../../middleware/auth'
import * as orderController from '../../controllers/admin/orderController'

const router = Router()

// All admin routes require authentication and admin role
router.use(authenticate, isAdmin)

// Get order statistics summary
router.get('/stats', orderController.getOrderStats)

// Get all orders with pagination and filters
router.get('/', orderController.getAllOrders)

// Get single order details
router.get('/:id', orderController.getOrderDetails)

// Update order status
router.patch('/:id/status', orderController.updateStatus)

// Update payment status
router.patch('/:id/payment-status', orderController.updatePaymentStatus)

export default router
