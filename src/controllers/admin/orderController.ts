import { Request, Response } from 'express'
import { query } from '../../config/database'
import { Order, OrderItem, updateOrderStatus, updateOrderPaymentStatus, restoreStock } from '../../models/orderModel'
import { emailService } from '../../services/emailService'

interface OrderListItem extends Order {
  customer_name: string
  customer_email: string
  item_count: number
}

interface OrderFilters {
  status?: string
  paymentStatus?: string
  search?: string
  startDate?: string
  endDate?: string
  page: number
  limit: number
}

/**
 * Get all orders with pagination and filters
 */
export const getAllOrders = async (req: Request, res: Response): Promise<void> => {
  try {
    const filters: OrderFilters = {
      status: req.query.status as string,
      paymentStatus: req.query.paymentStatus as string,
      search: req.query.search as string,
      startDate: req.query.startDate as string,
      endDate: req.query.endDate as string,
      page: Number(req.query.page) || 1,
      limit: Number(req.query.limit) || 20
    }

    const offset = (filters.page - 1) * filters.limit

    // Build WHERE clause
    const conditions: string[] = []
    const params: any[] = []

    if (filters.status) {
      conditions.push('o.order_status = ?')
      params.push(filters.status)
    }

    if (filters.paymentStatus) {
      conditions.push('o.payment_status = ?')
      params.push(filters.paymentStatus)
    }

    if (filters.search) {
      conditions.push('(o.order_number LIKE ? OR u.full_name LIKE ? OR u.email LIKE ?)')
      const searchTerm = `%${filters.search}%`
      params.push(searchTerm, searchTerm, searchTerm)
    }

    if (filters.startDate) {
      conditions.push('DATE(o.created_at) >= ?')
      params.push(filters.startDate)
    }

    if (filters.endDate) {
      conditions.push('DATE(o.created_at) <= ?')
      params.push(filters.endDate)
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''

    // Get total count
    const countResult = await query<any[]>(
      `SELECT COUNT(*) as total FROM orders o
       LEFT JOIN users u ON o.user_id = u.id
       ${whereClause}`,
      params
    )
    const total = Number(countResult[0]?.total) || 0

    // Get orders
    const orders = await query<OrderListItem[]>(
      `SELECT o.*, u.full_name as customer_name, u.email as customer_email,
              (SELECT COUNT(*) FROM order_items WHERE order_id = o.id) as item_count
       FROM orders o
       LEFT JOIN users u ON o.user_id = u.id
       ${whereClause}
       ORDER BY o.created_at DESC
       LIMIT ${filters.limit} OFFSET ${offset}`,
      params
    )

    res.json({
      success: true,
      data: {
        orders,
        pagination: {
          page: filters.page,
          limit: filters.limit,
          total,
          totalPages: Math.ceil(total / filters.limit)
        }
      }
    })
  } catch (error) {
    console.error('Error fetching orders:', error)
    res.status(500).json({ success: false, error: 'Failed to fetch orders' })
  }
}

/**
 * Get single order details with items
 */
export const getOrderDetails = async (req: Request, res: Response): Promise<void> => {
  try {
    const orderId = Number(req.params.id)

    if (!orderId) {
      res.status(400).json({ success: false, error: 'Invalid order ID' })
      return
    }

    // Get order with customer details
    const orderResult = await query<any[]>(
      `SELECT o.*, u.full_name as customer_name, u.email as customer_email, u.phone as customer_phone
       FROM orders o
       LEFT JOIN users u ON o.user_id = u.id
       WHERE o.id = ?`,
      [orderId]
    )

    if (!orderResult[0]) {
      res.status(404).json({ success: false, error: 'Order not found' })
      return
    }

    const order = orderResult[0]

    // Get order items with product details (get primary image from product_images table)
    const items = await query<OrderItem[]>(
      `SELECT oi.*,
              (SELECT pi.image_path FROM product_images pi
               WHERE pi.product_id = oi.product_id AND pi.is_primary = 1
               LIMIT 1) as thumbnail_url
       FROM order_items oi
       WHERE oi.order_id = ?`,
      [orderId]
    )

    // Get order status history (if tracking is implemented)
    const statusHistory = await query<any[]>(
      `SELECT * FROM order_status_history WHERE order_id = ? ORDER BY created_at DESC`,
      [orderId]
    ).catch(() => []) // Table might not exist yet

    res.json({
      success: true,
      data: {
        order,
        items,
        statusHistory
      }
    })
  } catch (error) {
    console.error('Error fetching order details:', error)
    res.status(500).json({ success: false, error: 'Failed to fetch order details' })
  }
}

/**
 * Update order status
 */
export const updateStatus = async (req: Request, res: Response): Promise<void> => {
  try {
    const orderId = Number(req.params.id)
    const { status, notes, tracking_number, carrier } = req.body

    if (!orderId) {
      res.status(400).json({ success: false, error: 'Invalid order ID' })
      return
    }

    const validStatuses = ['pending', 'processing', 'shipped', 'delivered', 'cancelled']
    if (!validStatuses.includes(status)) {
      res.status(400).json({ success: false, error: 'Invalid status' })
      return
    }

    // Get current order
    const orderResult = await query<Order[]>(
      'SELECT * FROM orders WHERE id = ?',
      [orderId]
    )

    if (!orderResult[0]) {
      res.status(404).json({ success: false, error: 'Order not found' })
      return
    }

    const currentOrder = orderResult[0]

    // Validation: Prevent invalid status transitions
    const currentStatus = currentOrder.order_status

    // Cannot cancel delivered orders
    if (status === 'cancelled' && currentStatus === 'delivered') {
      res.status(400).json({
        success: false,
        error: 'Cannot cancel a delivered order. Please process a return/refund instead.'
      })
      return
    }

    // Cannot modify cancelled orders (except maybe to restore, but that's complex)
    if (currentStatus === 'cancelled' && status !== 'cancelled') {
      res.status(400).json({
        success: false,
        error: 'Cannot change status of a cancelled order.'
      })
      return
    }

    // Cannot go backwards in status (except for cancellation)
    const statusOrder = ['pending', 'processing', 'shipped', 'delivered']
    const currentIndex = statusOrder.indexOf(currentStatus)
    const newIndex = statusOrder.indexOf(status)

    if (status !== 'cancelled' && currentIndex !== -1 && newIndex !== -1 && newIndex < currentIndex) {
      res.status(400).json({
        success: false,
        error: `Cannot change status from "${currentStatus}" to "${status}". Status can only move forward.`
      })
      return
    }

    // If cancelling, restore stock
    if (status === 'cancelled' && currentOrder.order_status !== 'cancelled') {
      await restoreStock(orderId)
    }

    // Update order status
    const updated = await updateOrderStatus(orderId, status)

    if (!updated) {
      res.status(500).json({ success: false, error: 'Failed to update order status' })
      return
    }

    // Update tracking info if provided (for shipped status)
    if (status === 'shipped' && (tracking_number || carrier)) {
      await query(
        `UPDATE orders SET tracking_number = ?, carrier = ? WHERE id = ?`,
        [tracking_number || null, carrier || null, orderId]
      )
    }

    // Add admin notes if provided
    if (notes) {
      await query(
        `UPDATE orders SET admin_notes = CONCAT(COALESCE(admin_notes, ''), '\n[', NOW(), '] ', ?) WHERE id = ?`,
        [notes, orderId]
      )
    }

    // Log status change
    try {
      await query(
        `INSERT INTO order_status_history (order_id, previous_status, new_status, notes, created_at)
         VALUES (?, ?, ?, ?, NOW())`,
        [orderId, currentOrder.order_status, status, notes || null]
      )
    } catch {
      // Table might not exist, continue anyway
    }

    // Send email notification based on status change
    try {
      // Get customer info for email
      const customerResult = await query<any[]>(
        `SELECT o.order_number, u.full_name, u.email
         FROM orders o
         LEFT JOIN users u ON o.user_id = u.id
         WHERE o.id = ?`,
        [orderId]
      )

      if (customerResult[0]?.email) {
        const { order_number, full_name, email } = customerResult[0]

        if (status === 'shipped') {
          await emailService.sendShippingConfirmationEmail(
            email,
            full_name,
            order_number,
            tracking_number,
            undefined, // tracking URL - could be added later
            undefined  // estimated delivery - could be added later
          )
          console.log(`Shipping confirmation email sent to ${email} for order ${order_number}`)
        } else if (status === 'delivered') {
          await emailService.sendOrderDeliveredEmail(email, full_name, order_number)
          console.log(`Delivery confirmation email sent to ${email} for order ${order_number}`)
        } else if (status === 'cancelled') {
          await emailService.sendOrderCancelledEmail(email, full_name, order_number, notes)
          console.log(`Cancellation email sent to ${email} for order ${order_number}`)
        }
      }
    } catch (emailError) {
      console.error('Failed to send status update email:', emailError)
      // Don't fail the request if email fails
    }

    res.json({
      success: true,
      message: 'Order status updated successfully',
      data: { order_id: orderId, status }
    })
  } catch (error) {
    console.error('Error updating order status:', error)
    res.status(500).json({ success: false, error: 'Failed to update order status' })
  }
}

/**
 * Update payment status
 */
export const updatePaymentStatus = async (req: Request, res: Response): Promise<void> => {
  try {
    const orderId = Number(req.params.id)
    const { payment_status, notes } = req.body

    if (!orderId) {
      res.status(400).json({ success: false, error: 'Invalid order ID' })
      return
    }

    const validStatuses = ['pending', 'paid', 'failed', 'refunded']
    if (!validStatuses.includes(payment_status)) {
      res.status(400).json({ success: false, error: 'Invalid payment status' })
      return
    }

    // Get current order
    const orderResult = await query<Order[]>(
      'SELECT * FROM orders WHERE id = ?',
      [orderId]
    )

    if (!orderResult[0]) {
      res.status(404).json({ success: false, error: 'Order not found' })
      return
    }

    // Update payment status
    const updated = await updateOrderPaymentStatus(orderId, payment_status)

    if (!updated) {
      res.status(500).json({ success: false, error: 'Failed to update payment status' })
      return
    }

    // Add admin notes if provided
    if (notes) {
      await query(
        `UPDATE orders SET admin_notes = CONCAT(COALESCE(admin_notes, ''), '\n[', NOW(), '] Payment: ', ?) WHERE id = ?`,
        [notes, orderId]
      )
    }

    res.json({
      success: true,
      message: 'Payment status updated successfully',
      data: { order_id: orderId, payment_status }
    })
  } catch (error) {
    console.error('Error updating payment status:', error)
    res.status(500).json({ success: false, error: 'Failed to update payment status' })
  }
}

/**
 * Get order statistics summary
 */
export const getOrderStats = async (_req: Request, res: Response): Promise<void> => {
  try {
    const stats = await query<any[]>(
      `SELECT
        COUNT(*) as total_orders,
        SUM(CASE WHEN order_status = 'pending' THEN 1 ELSE 0 END) as pending,
        SUM(CASE WHEN order_status = 'processing' THEN 1 ELSE 0 END) as processing,
        SUM(CASE WHEN order_status = 'shipped' THEN 1 ELSE 0 END) as shipped,
        SUM(CASE WHEN order_status = 'delivered' THEN 1 ELSE 0 END) as delivered,
        SUM(CASE WHEN order_status = 'cancelled' THEN 1 ELSE 0 END) as cancelled,
        SUM(CASE WHEN payment_status = 'paid' THEN 1 ELSE 0 END) as paid,
        SUM(CASE WHEN payment_status = 'pending' THEN 1 ELSE 0 END) as payment_pending,
        SUM(CASE WHEN payment_status = 'refunded' THEN 1 ELSE 0 END) as refunded
       FROM orders`
    )

    res.json({ success: true, data: stats[0] })
  } catch (error) {
    console.error('Error fetching order stats:', error)
    res.status(500).json({ success: false, error: 'Failed to fetch order stats' })
  }
}
