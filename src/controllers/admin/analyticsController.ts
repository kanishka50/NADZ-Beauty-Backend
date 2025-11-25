import { Request, Response } from 'express'
import {
  getSalesComparison,
  getDailySales,
  getMonthlySales,
  getTopProducts,
  getTopCategories,
  getTopBrands,
  getCustomerStats,
  getOrderStatusBreakdown,
  getRevenueByPaymentStatus,
  getLowStockProducts,
  getRecentOrders,
  getReviewAnalytics
} from '../../models/analyticsModel'

/**
 * Get default date range (last 30 days)
 */
function getDefaultDateRange(): { startDate: string; endDate: string } {
  const endDate = new Date()
  const startDate = new Date()
  startDate.setDate(startDate.getDate() - 30)

  return {
    startDate: startDate.toISOString().split('T')[0],
    endDate: endDate.toISOString().split('T')[0]
  }
}

/**
 * Parse date range from query params
 */
function parseDateRange(req: Request): { startDate: string; endDate: string } {
  const { startDate, endDate, period } = req.query

  // Handle preset periods
  if (period) {
    const end = new Date()
    const start = new Date()

    switch (period) {
      case 'today':
        break
      case 'yesterday':
        start.setDate(start.getDate() - 1)
        end.setDate(end.getDate() - 1)
        break
      case '7days':
        start.setDate(start.getDate() - 7)
        break
      case '30days':
        start.setDate(start.getDate() - 30)
        break
      case '90days':
        start.setDate(start.getDate() - 90)
        break
      case 'thisMonth':
        start.setDate(1)
        break
      case 'lastMonth':
        start.setMonth(start.getMonth() - 1)
        start.setDate(1)
        end.setDate(0) // Last day of previous month
        break
      case 'thisYear':
        start.setMonth(0, 1)
        break
      default:
        return getDefaultDateRange()
    }

    return {
      startDate: start.toISOString().split('T')[0],
      endDate: end.toISOString().split('T')[0]
    }
  }

  // Use provided dates or default
  if (startDate && endDate) {
    return {
      startDate: startDate as string,
      endDate: endDate as string
    }
  }

  return getDefaultDateRange()
}

/**
 * Get sales overview with comparison
 */
export const getSalesOverviewController = async (req: Request, res: Response): Promise<void> => {
  try {
    const dateRange = parseDateRange(req)
    const comparison = await getSalesComparison(dateRange)

    res.json({
      success: true,
      data: {
        ...comparison,
        dateRange
      }
    })
  } catch (error) {
    console.error('Error getting sales overview:', error)
    res.status(500).json({ success: false, error: 'Failed to get sales overview' })
  }
}

/**
 * Get daily sales chart data
 */
export const getDailySalesController = async (req: Request, res: Response): Promise<void> => {
  try {
    const dateRange = parseDateRange(req)
    const data = await getDailySales(dateRange)

    res.json({
      success: true,
      data: {
        sales: data,
        dateRange
      }
    })
  } catch (error) {
    console.error('Error getting daily sales:', error)
    res.status(500).json({ success: false, error: 'Failed to get daily sales' })
  }
}

/**
 * Get monthly sales for a year
 */
export const getMonthlySalesController = async (req: Request, res: Response): Promise<void> => {
  try {
    const year = Number(req.query.year) || new Date().getFullYear()
    const data = await getMonthlySales(year)

    res.json({
      success: true,
      data: {
        sales: data,
        year
      }
    })
  } catch (error) {
    console.error('Error getting monthly sales:', error)
    res.status(500).json({ success: false, error: 'Failed to get monthly sales' })
  }
}

/**
 * Get top selling products
 */
export const getTopProductsController = async (req: Request, res: Response): Promise<void> => {
  try {
    const dateRange = parseDateRange(req)
    const limit = Number(req.query.limit) || 10
    const data = await getTopProducts(dateRange, limit)

    res.json({
      success: true,
      data: {
        products: data,
        dateRange
      }
    })
  } catch (error) {
    console.error('Error getting top products:', error)
    res.status(500).json({ success: false, error: 'Failed to get top products' })
  }
}

/**
 * Get top categories
 */
export const getTopCategoriesController = async (req: Request, res: Response): Promise<void> => {
  try {
    const dateRange = parseDateRange(req)
    const limit = Number(req.query.limit) || 10
    const data = await getTopCategories(dateRange, limit)

    res.json({
      success: true,
      data: {
        categories: data,
        dateRange
      }
    })
  } catch (error) {
    console.error('Error getting top categories:', error)
    res.status(500).json({ success: false, error: 'Failed to get top categories' })
  }
}

/**
 * Get top brands
 */
export const getTopBrandsController = async (req: Request, res: Response): Promise<void> => {
  try {
    const dateRange = parseDateRange(req)
    const limit = Number(req.query.limit) || 10
    const data = await getTopBrands(dateRange, limit)

    res.json({
      success: true,
      data: {
        brands: data,
        dateRange
      }
    })
  } catch (error) {
    console.error('Error getting top brands:', error)
    res.status(500).json({ success: false, error: 'Failed to get top brands' })
  }
}

/**
 * Get customer statistics
 */
export const getCustomerStatsController = async (req: Request, res: Response): Promise<void> => {
  try {
    const dateRange = parseDateRange(req)
    const data = await getCustomerStats(dateRange)

    res.json({
      success: true,
      data: {
        ...data,
        dateRange
      }
    })
  } catch (error) {
    console.error('Error getting customer stats:', error)
    res.status(500).json({ success: false, error: 'Failed to get customer stats' })
  }
}

/**
 * Get order status breakdown
 */
export const getOrderStatusController = async (req: Request, res: Response): Promise<void> => {
  try {
    const dateRange = parseDateRange(req)
    const data = await getOrderStatusBreakdown(dateRange)

    res.json({
      success: true,
      data: {
        breakdown: data,
        dateRange
      }
    })
  } catch (error) {
    console.error('Error getting order status breakdown:', error)
    res.status(500).json({ success: false, error: 'Failed to get order status breakdown' })
  }
}

/**
 * Get revenue by payment status
 */
export const getPaymentStatsController = async (req: Request, res: Response): Promise<void> => {
  try {
    const dateRange = parseDateRange(req)
    const data = await getRevenueByPaymentStatus(dateRange)

    res.json({
      success: true,
      data: {
        payments: data,
        dateRange
      }
    })
  } catch (error) {
    console.error('Error getting payment stats:', error)
    res.status(500).json({ success: false, error: 'Failed to get payment stats' })
  }
}

/**
 * Get low stock alerts
 */
export const getLowStockController = async (req: Request, res: Response): Promise<void> => {
  try {
    const threshold = Number(req.query.threshold) || 10
    const limit = Number(req.query.limit) || 20
    const data = await getLowStockProducts(threshold, limit)

    res.json({
      success: true,
      data: {
        products: data,
        threshold
      }
    })
  } catch (error) {
    console.error('Error getting low stock products:', error)
    res.status(500).json({ success: false, error: 'Failed to get low stock products' })
  }
}

/**
 * Get recent orders
 */
export const getRecentOrdersController = async (req: Request, res: Response): Promise<void> => {
  try {
    const limit = Number(req.query.limit) || 10
    const data = await getRecentOrders(limit)

    res.json({
      success: true,
      data: {
        orders: data
      }
    })
  } catch (error) {
    console.error('Error getting recent orders:', error)
    res.status(500).json({ success: false, error: 'Failed to get recent orders' })
  }
}

/**
 * Get review analytics
 */
export const getReviewAnalyticsController = async (req: Request, res: Response): Promise<void> => {
  try {
    const dateRange = parseDateRange(req)
    const data = await getReviewAnalytics(dateRange)

    res.json({
      success: true,
      data: {
        ...data,
        dateRange
      }
    })
  } catch (error) {
    console.error('Error getting review analytics:', error)
    res.status(500).json({ success: false, error: 'Failed to get review analytics' })
  }
}

/**
 * Get comprehensive dashboard data (all stats in one call)
 */
export const getDashboardData = async (req: Request, res: Response): Promise<void> => {
  try {
    const dateRange = parseDateRange(req)

    const [
      salesComparison,
      dailySales,
      topProducts,
      topCategories,
      customerStats,
      orderStatus,
      lowStock,
      recentOrders,
      reviewStats
    ] = await Promise.all([
      getSalesComparison(dateRange),
      getDailySales(dateRange),
      getTopProducts(dateRange, 5),
      getTopCategories(dateRange, 5),
      getCustomerStats(dateRange),
      getOrderStatusBreakdown(dateRange),
      getLowStockProducts(10, 5),
      getRecentOrders(5),
      getReviewAnalytics(dateRange)
    ])

    res.json({
      success: true,
      data: {
        dateRange,
        sales: salesComparison,
        dailySales,
        topProducts,
        topCategories,
        customers: customerStats,
        orderStatus,
        lowStock,
        recentOrders,
        reviews: reviewStats
      }
    })
  } catch (error) {
    console.error('Error getting dashboard data:', error)
    res.status(500).json({ success: false, error: 'Failed to get dashboard data' })
  }
}
