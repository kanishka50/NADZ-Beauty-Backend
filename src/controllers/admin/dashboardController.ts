import { Request, Response } from 'express'
import { query } from '../../config/database'

interface DashboardStats {
  totalRevenue: number
  totalOrders: number
  totalCustomers: number
  pendingOrders: number
  todayRevenue: number
  todayOrders: number
  monthlyRevenue: number
  monthlyOrders: number
}

interface RecentOrder {
  id: number
  order_number: string
  customer_name: string
  grand_total: number
  order_status: string
  payment_status: string
  created_at: Date
}

interface LowStockProduct {
  id: number
  product_name: string
  variant_name: string
  sku: string
  stock_quantity: number
}

interface SalesAnalytics {
  dailySales: { date: string; revenue: number; orders: number }[]
  monthlySales: { month: string; revenue: number; orders: number }[]
  topProducts: { product_name: string; total_sold: number; revenue: number }[]
  ordersByStatus: { status: string; count: number }[]
}

/**
 * Get dashboard statistics
 */
export const getStats = async (_req: Request, res: Response): Promise<void> => {
  try {
    // Total revenue (all time, paid orders only)
    const totalRevenueResult = await query<any[]>(
      `SELECT COALESCE(SUM(grand_total), 0) as total FROM orders WHERE payment_status = 'paid'`
    )
    const totalRevenue = Number(totalRevenueResult[0]?.total) || 0

    // Total orders (all time)
    const totalOrdersResult = await query<any[]>(
      `SELECT COUNT(*) as total FROM orders`
    )
    const totalOrders = Number(totalOrdersResult[0]?.total) || 0

    // Total customers
    const totalCustomersResult = await query<any[]>(
      `SELECT COUNT(*) as total FROM users WHERE is_active = 1 AND is_blocked = 0`
    )
    const totalCustomers = Number(totalCustomersResult[0]?.total) || 0

    // Pending orders
    const pendingOrdersResult = await query<any[]>(
      `SELECT COUNT(*) as total FROM orders WHERE order_status IN ('pending', 'processing')`
    )
    const pendingOrders = Number(pendingOrdersResult[0]?.total) || 0

    // Today's revenue
    const todayRevenueResult = await query<any[]>(
      `SELECT COALESCE(SUM(grand_total), 0) as total FROM orders
       WHERE payment_status = 'paid' AND DATE(created_at) = CURDATE()`
    )
    const todayRevenue = Number(todayRevenueResult[0]?.total) || 0

    // Today's orders
    const todayOrdersResult = await query<any[]>(
      `SELECT COUNT(*) as total FROM orders WHERE DATE(created_at) = CURDATE()`
    )
    const todayOrders = Number(todayOrdersResult[0]?.total) || 0

    // This month's revenue
    const monthlyRevenueResult = await query<any[]>(
      `SELECT COALESCE(SUM(grand_total), 0) as total FROM orders
       WHERE payment_status = 'paid'
       AND YEAR(created_at) = YEAR(CURDATE())
       AND MONTH(created_at) = MONTH(CURDATE())`
    )
    const monthlyRevenue = Number(monthlyRevenueResult[0]?.total) || 0

    // This month's orders
    const monthlyOrdersResult = await query<any[]>(
      `SELECT COUNT(*) as total FROM orders
       WHERE YEAR(created_at) = YEAR(CURDATE())
       AND MONTH(created_at) = MONTH(CURDATE())`
    )
    const monthlyOrders = Number(monthlyOrdersResult[0]?.total) || 0

    const stats: DashboardStats = {
      totalRevenue,
      totalOrders,
      totalCustomers,
      pendingOrders,
      todayRevenue,
      todayOrders,
      monthlyRevenue,
      monthlyOrders
    }

    res.json({ success: true, data: stats })
  } catch (error) {
    console.error('Error fetching dashboard stats:', error)
    res.status(500).json({ success: false, error: 'Failed to fetch dashboard stats' })
  }
}

/**
 * Get recent orders
 */
export const getRecentOrders = async (req: Request, res: Response): Promise<void> => {
  try {
    const limit = Number(req.query.limit) || 10

    const orders = await query<RecentOrder[]>(
      `SELECT o.id, o.order_number, u.full_name as customer_name,
              o.grand_total, o.order_status, o.payment_status, o.created_at
       FROM orders o
       LEFT JOIN users u ON o.user_id = u.id
       ORDER BY o.created_at DESC
       LIMIT ${limit}`
    )

    res.json({ success: true, data: orders })
  } catch (error) {
    console.error('Error fetching recent orders:', error)
    res.status(500).json({ success: false, error: 'Failed to fetch recent orders' })
  }
}

/**
 * Get low stock products
 */
export const getLowStockProducts = async (req: Request, res: Response): Promise<void> => {
  try {
    const threshold = Number(req.query.threshold) || 10
    const limit = Number(req.query.limit) || 20

    // Simplified query - works with both old and new variant schema
    const products = await query<LowStockProduct[]>(
      `SELECT pv.id, p.name as product_name,
              pv.sku, pv.stock_quantity
       FROM product_variants pv
       JOIN products p ON pv.product_id = p.id
       WHERE pv.stock_quantity <= ${threshold} AND pv.is_active = 1
       ORDER BY pv.stock_quantity ASC
       LIMIT ${limit}`
    )

    // Add empty variant_name for consistency
    const result = products.map(p => ({ ...p, variant_name: '' }))

    res.json({ success: true, data: result })
  } catch (error) {
    console.error('Error fetching low stock products:', error)
    res.status(500).json({ success: false, error: 'Failed to fetch low stock products' })
  }
}

/**
 * Get sales analytics
 */
export const getAnalytics = async (req: Request, res: Response): Promise<void> => {
  try {
    const days = Number(req.query.days) || 30

    // Daily sales for the last N days
    const dailySales = await query<any[]>(
      `SELECT DATE(created_at) as date,
              COALESCE(SUM(CASE WHEN payment_status = 'paid' THEN grand_total ELSE 0 END), 0) as revenue,
              COUNT(*) as orders
       FROM orders
       WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL ${days} DAY)
       GROUP BY DATE(created_at)
       ORDER BY date ASC`
    )

    // Monthly sales for the last 12 months
    const monthlySales = await query<any[]>(
      `SELECT DATE_FORMAT(created_at, '%Y-%m') as month,
              COALESCE(SUM(CASE WHEN payment_status = 'paid' THEN grand_total ELSE 0 END), 0) as revenue,
              COUNT(*) as orders
       FROM orders
       WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL 12 MONTH)
       GROUP BY DATE_FORMAT(created_at, '%Y-%m')
       ORDER BY month ASC`
    )

    // Top selling products
    const topProducts = await query<any[]>(
      `SELECT oi.product_name,
              SUM(oi.quantity) as total_sold,
              SUM(oi.line_total) as revenue
       FROM order_items oi
       JOIN orders o ON oi.order_id = o.id
       WHERE o.payment_status = 'paid'
       GROUP BY oi.product_name
       ORDER BY total_sold DESC
       LIMIT 10`
    )

    // Orders by status
    const ordersByStatus = await query<any[]>(
      `SELECT order_status as status, COUNT(*) as count
       FROM orders
       GROUP BY order_status`
    )

    const analytics: SalesAnalytics = {
      dailySales: dailySales.map(d => ({
        date: d.date instanceof Date ? d.date.toISOString().split('T')[0] : String(d.date),
        revenue: Number(d.revenue),
        orders: Number(d.orders)
      })),
      monthlySales: monthlySales.map(m => ({
        month: String(m.month),
        revenue: Number(m.revenue),
        orders: Number(m.orders)
      })),
      topProducts: topProducts.map(p => ({
        product_name: p.product_name,
        total_sold: Number(p.total_sold),
        revenue: Number(p.revenue)
      })),
      ordersByStatus: ordersByStatus.map(s => ({
        status: s.status,
        count: Number(s.count)
      }))
    }

    res.json({ success: true, data: analytics })
  } catch (error) {
    console.error('Error fetching analytics:', error)
    res.status(500).json({ success: false, error: 'Failed to fetch analytics' })
  }
}
