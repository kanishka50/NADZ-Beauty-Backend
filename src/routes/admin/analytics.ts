import { Router } from 'express'
import { authenticate, isAdmin } from '../../middleware/auth'
import * as analyticsController from '../../controllers/admin/analyticsController'

const router = Router()

// All analytics routes require admin authentication
router.use(authenticate, isAdmin)

// Dashboard - all data in one call
router.get('/dashboard', analyticsController.getDashboardData)

// Sales analytics
router.get('/sales/overview', analyticsController.getSalesOverviewController)
router.get('/sales/daily', analyticsController.getDailySalesController)
router.get('/sales/monthly', analyticsController.getMonthlySalesController)

// Product analytics
router.get('/products/top', analyticsController.getTopProductsController)
router.get('/categories/top', analyticsController.getTopCategoriesController)
router.get('/brands/top', analyticsController.getTopBrandsController)

// Customer analytics
router.get('/customers', analyticsController.getCustomerStatsController)

// Order analytics
router.get('/orders/status', analyticsController.getOrderStatusController)
router.get('/orders/recent', analyticsController.getRecentOrdersController)
router.get('/payments', analyticsController.getPaymentStatsController)

// Inventory analytics
router.get('/inventory/low-stock', analyticsController.getLowStockController)

// Review analytics
router.get('/reviews', analyticsController.getReviewAnalyticsController)

export default router
