import { query } from '../config/database'

interface DateRange {
  startDate: string
  endDate: string
}

interface SalesOverview {
  total_revenue: number
  total_orders: number
  average_order_value: number
  total_items_sold: number
}

interface DailySales {
  date: string
  revenue: number
  orders: number
  items_sold: number
}

interface TopProduct {
  product_id: number
  product_name: string
  product_slug: string
  total_quantity: number
  total_revenue: number
  order_count: number
}

interface TopCategory {
  category_id: number
  category_name: string
  total_quantity: number
  total_revenue: number
  product_count: number
}

interface TopBrand {
  brand_id: number
  brand_name: string
  total_quantity: number
  total_revenue: number
  product_count: number
}

interface CustomerStats {
  total_customers: number
  new_customers: number
  returning_customers: number
  customers_with_orders: number
}

interface OrderStatusBreakdown {
  status: string
  count: number
  percentage: number
}

interface RevenueByPaymentStatus {
  payment_status: string
  total_revenue: number
  order_count: number
}

/**
 * Get sales overview for a date range
 */
export async function getSalesOverview(dateRange: DateRange): Promise<SalesOverview> {
  const result = await query<any[]>(
    `SELECT
      COALESCE(SUM(grand_total), 0) as total_revenue,
      COUNT(*) as total_orders,
      COALESCE(AVG(grand_total), 0) as average_order_value,
      COALESCE(SUM(oi.total_items), 0) as total_items_sold
    FROM orders o
    LEFT JOIN (
      SELECT order_id, SUM(quantity) as total_items
      FROM order_items
      GROUP BY order_id
    ) oi ON o.id = oi.order_id
    WHERE o.created_at >= ? AND o.created_at < DATE_ADD(?, INTERVAL 1 DAY)
      AND o.order_status != 'cancelled'`,
    [dateRange.startDate, dateRange.endDate]
  )

  return {
    total_revenue: Number(result[0]?.total_revenue) || 0,
    total_orders: Number(result[0]?.total_orders) || 0,
    average_order_value: Number(result[0]?.average_order_value) || 0,
    total_items_sold: Number(result[0]?.total_items_sold) || 0
  }
}

/**
 * Get sales comparison with previous period
 */
export async function getSalesComparison(dateRange: DateRange): Promise<{
  current: SalesOverview
  previous: SalesOverview
  percentageChange: {
    revenue: number
    orders: number
    average_order_value: number
  }
}> {
  const startDate = new Date(dateRange.startDate)
  const endDate = new Date(dateRange.endDate)
  const daysDiff = Math.ceil((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24))

  const previousStartDate = new Date(startDate)
  previousStartDate.setDate(previousStartDate.getDate() - daysDiff - 1)
  const previousEndDate = new Date(startDate)
  previousEndDate.setDate(previousEndDate.getDate() - 1)

  const current = await getSalesOverview(dateRange)
  const previous = await getSalesOverview({
    startDate: previousStartDate.toISOString().split('T')[0],
    endDate: previousEndDate.toISOString().split('T')[0]
  })

  const calculateChange = (curr: number, prev: number): number => {
    if (prev === 0) return curr > 0 ? 100 : 0
    return ((curr - prev) / prev) * 100
  }

  return {
    current,
    previous,
    percentageChange: {
      revenue: calculateChange(current.total_revenue, previous.total_revenue),
      orders: calculateChange(current.total_orders, previous.total_orders),
      average_order_value: calculateChange(current.average_order_value, previous.average_order_value)
    }
  }
}

/**
 * Get daily sales data for charts
 */
export async function getDailySales(dateRange: DateRange): Promise<DailySales[]> {
  const result = await query<any[]>(
    `SELECT
      DATE(o.created_at) as date,
      COALESCE(SUM(o.grand_total), 0) as revenue,
      COUNT(*) as orders,
      COALESCE(SUM(oi.total_items), 0) as items_sold
    FROM orders o
    LEFT JOIN (
      SELECT order_id, SUM(quantity) as total_items
      FROM order_items
      GROUP BY order_id
    ) oi ON o.id = oi.order_id
    WHERE o.created_at >= ? AND o.created_at < DATE_ADD(?, INTERVAL 1 DAY)
      AND o.order_status != 'cancelled'
    GROUP BY DATE(o.created_at)
    ORDER BY date ASC`,
    [dateRange.startDate, dateRange.endDate]
  )

  return result.map(row => ({
    date: row.date,
    revenue: Number(row.revenue) || 0,
    orders: Number(row.orders) || 0,
    items_sold: Number(row.items_sold) || 0
  }))
}

/**
 * Get monthly sales data
 */
export async function getMonthlySales(year: number): Promise<{
  month: number
  month_name: string
  revenue: number
  orders: number
}[]> {
  const result = await query<any[]>(
    `SELECT
      MONTH(created_at) as month,
      MONTHNAME(created_at) as month_name,
      COALESCE(SUM(grand_total), 0) as revenue,
      COUNT(*) as orders
    FROM orders
    WHERE YEAR(created_at) = ?
      AND order_status != 'cancelled'
    GROUP BY MONTH(created_at), MONTHNAME(created_at)
    ORDER BY month ASC`,
    [year]
  )

  return result.map(row => ({
    month: Number(row.month),
    month_name: row.month_name,
    revenue: Number(row.revenue) || 0,
    orders: Number(row.orders) || 0
  }))
}

/**
 * Get top selling products
 */
export async function getTopProducts(dateRange: DateRange, limit = 10): Promise<TopProduct[]> {
  const result = await query<any[]>(
    `SELECT
      oi.product_id,
      oi.product_name,
      p.slug as product_slug,
      SUM(oi.quantity) as total_quantity,
      SUM(oi.line_total) as total_revenue,
      COUNT(DISTINCT oi.order_id) as order_count
    FROM order_items oi
    JOIN orders o ON oi.order_id = o.id
    LEFT JOIN products p ON oi.product_id = p.id
    WHERE o.created_at >= ? AND o.created_at < DATE_ADD(?, INTERVAL 1 DAY)
      AND o.order_status != 'cancelled'
    GROUP BY oi.product_id, oi.product_name, p.slug
    ORDER BY total_revenue DESC
    LIMIT ${limit}`,
    [dateRange.startDate, dateRange.endDate]
  )

  return result.map(row => ({
    product_id: row.product_id,
    product_name: row.product_name,
    product_slug: row.product_slug || '',
    total_quantity: Number(row.total_quantity) || 0,
    total_revenue: Number(row.total_revenue) || 0,
    order_count: Number(row.order_count) || 0
  }))
}

/**
 * Get top categories by revenue
 */
export async function getTopCategories(dateRange: DateRange, limit = 10): Promise<TopCategory[]> {
  const result = await query<any[]>(
    `SELECT
      c.id as category_id,
      c.name as category_name,
      SUM(oi.quantity) as total_quantity,
      SUM(oi.line_total) as total_revenue,
      COUNT(DISTINCT oi.product_id) as product_count
    FROM order_items oi
    JOIN orders o ON oi.order_id = o.id
    JOIN products p ON oi.product_id = p.id
    JOIN categories c ON p.category_id = c.id
    WHERE o.created_at >= ? AND o.created_at < DATE_ADD(?, INTERVAL 1 DAY)
      AND o.order_status != 'cancelled'
    GROUP BY c.id, c.name
    ORDER BY total_revenue DESC
    LIMIT ${limit}`,
    [dateRange.startDate, dateRange.endDate]
  )

  return result.map(row => ({
    category_id: row.category_id,
    category_name: row.category_name,
    total_quantity: Number(row.total_quantity) || 0,
    total_revenue: Number(row.total_revenue) || 0,
    product_count: Number(row.product_count) || 0
  }))
}

/**
 * Get top brands by revenue
 */
export async function getTopBrands(dateRange: DateRange, limit = 10): Promise<TopBrand[]> {
  const result = await query<any[]>(
    `SELECT
      b.id as brand_id,
      b.name as brand_name,
      SUM(oi.quantity) as total_quantity,
      SUM(oi.line_total) as total_revenue,
      COUNT(DISTINCT oi.product_id) as product_count
    FROM order_items oi
    JOIN orders o ON oi.order_id = o.id
    JOIN products p ON oi.product_id = p.id
    JOIN brands b ON p.brand_id = b.id
    WHERE o.created_at >= ? AND o.created_at < DATE_ADD(?, INTERVAL 1 DAY)
      AND o.order_status != 'cancelled'
    GROUP BY b.id, b.name
    ORDER BY total_revenue DESC
    LIMIT ${limit}`,
    [dateRange.startDate, dateRange.endDate]
  )

  return result.map(row => ({
    brand_id: row.brand_id,
    brand_name: row.brand_name,
    total_quantity: Number(row.total_quantity) || 0,
    total_revenue: Number(row.total_revenue) || 0,
    product_count: Number(row.product_count) || 0
  }))
}

/**
 * Get customer statistics
 */
export async function getCustomerStats(dateRange: DateRange): Promise<CustomerStats> {
  // Total customers (all users in users table are customers, admins are in separate table)
  const totalResult = await query<any[]>(
    `SELECT COUNT(*) as total FROM users WHERE deleted_at IS NULL`
  )

  // New customers in period
  const newResult = await query<any[]>(
    `SELECT COUNT(*) as total FROM users
     WHERE deleted_at IS NULL
       AND created_at >= ? AND created_at < DATE_ADD(?, INTERVAL 1 DAY)`,
    [dateRange.startDate, dateRange.endDate]
  )

  // Customers with orders in period
  const withOrdersResult = await query<any[]>(
    `SELECT COUNT(DISTINCT user_id) as total FROM orders
     WHERE created_at >= ? AND created_at < DATE_ADD(?, INTERVAL 1 DAY)
       AND order_status != 'cancelled'`,
    [dateRange.startDate, dateRange.endDate]
  )

  // Returning customers (more than 1 order total)
  const returningResult = await query<any[]>(
    `SELECT COUNT(*) as total FROM (
      SELECT user_id FROM orders
      WHERE order_status != 'cancelled'
      GROUP BY user_id
      HAVING COUNT(*) > 1
    ) as returning_customers`
  )

  return {
    total_customers: Number(totalResult[0]?.total) || 0,
    new_customers: Number(newResult[0]?.total) || 0,
    customers_with_orders: Number(withOrdersResult[0]?.total) || 0,
    returning_customers: Number(returningResult[0]?.total) || 0
  }
}

/**
 * Get order status breakdown
 */
export async function getOrderStatusBreakdown(dateRange: DateRange): Promise<OrderStatusBreakdown[]> {
  const result = await query<any[]>(
    `SELECT
      order_status as status,
      COUNT(*) as count
    FROM orders
    WHERE created_at >= ? AND created_at < DATE_ADD(?, INTERVAL 1 DAY)
    GROUP BY order_status`,
    [dateRange.startDate, dateRange.endDate]
  )

  const total = result.reduce((sum, row) => sum + Number(row.count), 0)

  return result.map(row => ({
    status: row.status,
    count: Number(row.count) || 0,
    percentage: total > 0 ? (Number(row.count) / total) * 100 : 0
  }))
}

/**
 * Get revenue by payment status
 */
export async function getRevenueByPaymentStatus(dateRange: DateRange): Promise<RevenueByPaymentStatus[]> {
  const result = await query<any[]>(
    `SELECT
      payment_status,
      COALESCE(SUM(grand_total), 0) as total_revenue,
      COUNT(*) as order_count
    FROM orders
    WHERE created_at >= ? AND created_at < DATE_ADD(?, INTERVAL 1 DAY)
    GROUP BY payment_status`,
    [dateRange.startDate, dateRange.endDate]
  )

  return result.map(row => ({
    payment_status: row.payment_status,
    total_revenue: Number(row.total_revenue) || 0,
    order_count: Number(row.order_count) || 0
  }))
}

/**
 * Get low stock products
 */
export async function getLowStockProducts(threshold = 10, limit = 20): Promise<{
  product_id: number
  product_name: string
  variant_id: number
  variant_sku: string
  variant_name: string
  stock_quantity: number
  low_stock_threshold: number
}[]> {
  const result = await query<any[]>(
    `SELECT
      p.id as product_id,
      p.name as product_name,
      pv.id as variant_id,
      pv.sku as variant_sku,
      pv.variant_name,
      pv.stock_quantity,
      COALESCE(pv.low_stock_threshold, ?) as low_stock_threshold
    FROM product_variants pv
    JOIN products p ON pv.product_id = p.id
    WHERE pv.stock_quantity <= COALESCE(pv.low_stock_threshold, ?)
      AND p.is_active = 1
    ORDER BY pv.stock_quantity ASC
    LIMIT ${limit}`,
    [threshold, threshold]
  )

  return result.map(row => ({
    product_id: row.product_id,
    product_name: row.product_name,
    variant_id: row.variant_id,
    variant_sku: row.variant_sku,
    variant_name: row.variant_name || 'Default',
    stock_quantity: Number(row.stock_quantity) || 0,
    low_stock_threshold: Number(row.low_stock_threshold) || threshold
  }))
}

/**
 * Get recent orders
 */
export async function getRecentOrders(limit = 10): Promise<{
  id: number
  order_number: string
  customer_name: string
  grand_total: number
  order_status: string
  payment_status: string
  created_at: string
}[]> {
  const result = await query<any[]>(
    `SELECT
      o.id,
      o.order_number,
      u.full_name as customer_name,
      o.grand_total,
      o.order_status,
      o.payment_status,
      o.created_at
    FROM orders o
    LEFT JOIN users u ON o.user_id = u.id
    ORDER BY o.created_at DESC
    LIMIT ${limit}`
  )

  return result.map(row => ({
    id: row.id,
    order_number: row.order_number,
    customer_name: row.customer_name || 'Guest',
    grand_total: Number(row.grand_total) || 0,
    order_status: row.order_status,
    payment_status: row.payment_status,
    created_at: row.created_at
  }))
}

/**
 * Get review statistics
 */
export async function getReviewAnalytics(dateRange: DateRange): Promise<{
  total_reviews: number
  average_rating: number
  pending_reviews: number
  rating_distribution: { rating: number; count: number }[]
}> {
  const statsResult = await query<any[]>(
    `SELECT
      COUNT(*) as total_reviews,
      AVG(rating) as average_rating,
      SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending_reviews
    FROM reviews
    WHERE created_at >= ? AND created_at < DATE_ADD(?, INTERVAL 1 DAY)`,
    [dateRange.startDate, dateRange.endDate]
  )

  const distributionResult = await query<any[]>(
    `SELECT rating, COUNT(*) as count
     FROM reviews
     WHERE created_at >= ? AND created_at < DATE_ADD(?, INTERVAL 1 DAY)
     GROUP BY rating
     ORDER BY rating DESC`,
    [dateRange.startDate, dateRange.endDate]
  )

  return {
    total_reviews: Number(statsResult[0]?.total_reviews) || 0,
    average_rating: Number(statsResult[0]?.average_rating) || 0,
    pending_reviews: Number(statsResult[0]?.pending_reviews) || 0,
    rating_distribution: distributionResult.map(row => ({
      rating: Number(row.rating),
      count: Number(row.count)
    }))
  }
}
