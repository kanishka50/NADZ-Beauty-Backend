import { Router } from 'express'
import { authenticate, isAdmin } from '../../middleware/auth'
import * as dashboardController from '../../controllers/admin/dashboardController'

const router = Router()

// All admin routes require authentication and admin role
router.use(authenticate, isAdmin)

// Get dashboard statistics
router.get('/stats', dashboardController.getStats)

// Get recent orders
router.get('/recent-orders', dashboardController.getRecentOrders)

// Get low stock products
router.get('/low-stock', dashboardController.getLowStockProducts)

// Get sales analytics
router.get('/analytics', dashboardController.getAnalytics)

export default router
