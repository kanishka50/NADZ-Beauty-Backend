import { Response } from 'express'
import Stripe from 'stripe'
import { AuthRequest } from '../types'
import { query } from '../config/database'
import { getCartWithItems, clearCart, getCartByUserId } from '../models/cartModel'
import { getAddressById } from '../models/addressModel'
import {
  createOrder,
  createOrderItem,
  getOrderWithItems,
  getOrdersByUserId,
  getOrderByNumber,
  updateOrderPaymentStatus,
  getExchangeRate,
  getShippingCost,
  deductStock,
  getOrderByPaymentIntentId,
  checkStockAvailability,
  getUserById
} from '../models/orderModel'
import { validateCoupon, recordCouponUsage, getCouponByCode } from '../models/couponModel'
import { emailService } from '../services/emailService'

// Initialize Stripe
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || '', {
  apiVersion: '2023-10-16'
})

/**
 * Get checkout summary (cart + shipping cost calculation)
 * GET /api/checkout/summary
 */
export const getCheckoutSummary = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id

    if (!userId) {
      res.status(401).json({ success: false, error: 'Authentication required' })
      return
    }

    // Get user's cart by user ID first
    const userCart = await getCartByUserId(userId)

    if (!userCart) {
      res.status(400).json({ success: false, error: 'Cart is empty' })
      return
    }

    // Get cart with items using cart ID
    const cart = await getCartWithItems(userCart.id)

    if (!cart || cart.items.length === 0) {
      res.status(400).json({ success: false, error: 'Cart is empty' })
      return
    }

    // Calculate totals - use variant_price * quantity since line_total is calculated
    const subtotal = cart.items.reduce((sum, item) => sum + (parseFloat(item.variant_price?.toString() || '0') * item.quantity), 0)
    const shippingCost = await getShippingCost(subtotal)
    const exchangeRate = await getExchangeRate()
    const grandTotal = subtotal + shippingCost
    const grandTotalSGD = parseFloat((grandTotal * exchangeRate).toFixed(2))

    res.status(200).json({
      success: true,
      data: {
        items: cart.items,
        subtotal,
        shipping_cost: shippingCost,
        grand_total: grandTotal,
        exchange_rate: exchangeRate,
        grand_total_sgd: grandTotalSGD,
        display_currency: 'LKR',
        payment_currency: 'SGD'
      }
    })
  } catch (error) {
    console.error('Error getting checkout summary:', error)
    res.status(500).json({ success: false, error: 'Failed to get checkout summary' })
  }
}

/**
 * Create Stripe payment intent
 * POST /api/checkout/create-payment-intent
 *
 * This endpoint:
 * 1. Checks stock availability BEFORE creating payment intent
 * 2. Uses idempotency key to prevent duplicate charges
 * 3. Stores metadata for webhook order creation
 */
export const createPaymentIntent = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id
    const { shipping_address_id, coupon_code } = req.body

    if (!userId) {
      res.status(401).json({ success: false, error: 'Authentication required' })
      return
    }

    // Get user's cart by user ID first
    const userCart = await getCartByUserId(userId)

    if (!userCart) {
      res.status(400).json({ success: false, error: 'Cart is empty' })
      return
    }

    // Get cart with items using cart ID
    const cart = await getCartWithItems(userCart.id)

    if (!cart || cart.items.length === 0) {
      res.status(400).json({ success: false, error: 'Cart is empty' })
      return
    }

    // OPTION B: Check stock availability BEFORE creating payment intent
    const stockItems = cart.items
      .filter(item => item.variant_id)
      .map(item => ({
        variant_id: item.variant_id!,
        quantity: item.quantity,
        product_name: item.product_name
      }))

    const stockCheck = await checkStockAvailability(stockItems)

    if (!stockCheck.available) {
      res.status(400).json({
        success: false,
        error: 'Some items are out of stock',
        out_of_stock: stockCheck.outOfStock
      })
      return
    }

    // Calculate totals
    const subtotal = cart.items.reduce((sum, item) => sum + (parseFloat(item.variant_price?.toString() || '0') * item.quantity), 0)
    const shippingCost = await getShippingCost(subtotal)
    const exchangeRate = await getExchangeRate()

    // Validate and apply coupon if provided
    let discountAmount = 0
    let validatedCouponCode: string | null = null

    console.log('[Payment Intent] Received coupon_code from request:', coupon_code)

    if (coupon_code) {
      const couponValidation = await validateCoupon(coupon_code, userId, subtotal)
      console.log('[Payment Intent] Coupon validation result:', JSON.stringify(couponValidation))
      if (couponValidation.valid && couponValidation.discount_amount) {
        discountAmount = couponValidation.discount_amount
        validatedCouponCode = coupon_code
        console.log('[Payment Intent] Coupon validated - code:', validatedCouponCode, 'discount:', discountAmount)
      } else {
        res.status(400).json({ success: false, error: couponValidation.error || 'Invalid coupon' })
        return
      }
    }

    const grandTotal = Math.max(0, subtotal + shippingCost - discountAmount)
    const grandTotalSGD = parseFloat((grandTotal * exchangeRate).toFixed(2))

    // Amount in cents for Stripe
    const amountInCents = Math.round(grandTotalSGD * 100)

    // Get user email for receipt
    const [user] = await query<any[]>('SELECT email FROM users WHERE id = ?', [userId])

    // Create idempotency key based on cart ID, user, amount, coupon, and timestamp (rounded to minute)
    // This prevents duplicate charges if user clicks "Pay" multiple times
    // Including amount and coupon ensures new payment intent is created when these change
    const timestamp = Math.floor(Date.now() / 60000) // Round to minute
    const couponPart = validatedCouponCode || 'none'
    const idempotencyKey = `payment_intent_cart_${cart.id}_user_${userId}_amt_${amountInCents}_coupon_${couponPart}_${timestamp}`

    // Create Stripe payment intent with idempotency key
    const paymentIntent = await stripe.paymentIntents.create({
      amount: amountInCents,
      currency: 'sgd',
      receipt_email: user?.email,
      // Store all necessary data for webhook order creation
      metadata: {
        user_id: userId.toString(),
        cart_id: cart.id.toString(),
        subtotal_lkr: subtotal.toString(),
        shipping_cost_lkr: shippingCost.toString(),
        discount_amount_lkr: discountAmount.toString(),
        grand_total_lkr: grandTotal.toString(),
        exchange_rate: exchangeRate.toString(),
        shipping_address_id: shipping_address_id?.toString() || '',
        coupon_code: validatedCouponCode || ''
      }
    }, {
      idempotencyKey // Prevents duplicate payment intents
    })

    res.status(200).json({
      success: true,
      data: {
        client_secret: paymentIntent.client_secret,
        payment_intent_id: paymentIntent.id,
        amount_sgd: grandTotalSGD,
        amount_lkr: grandTotal
      }
    })
  } catch (error: any) {
    console.error('Error creating payment intent:', error)

    // Handle Stripe errors specifically
    if (error.type === 'StripeIdempotencyError') {
      res.status(400).json({
        success: false,
        error: 'A payment is already being processed. Please wait.'
      })
      return
    }

    res.status(500).json({ success: false, error: 'Failed to create payment intent' })
  }
}

/**
 * Helper function to create order from payment
 * Used by both /place-order and webhook
 * Returns existing order if already created (idempotent)
 */
async function createOrderFromPayment(
  paymentIntentId: string,
  userId: number,
  shippingData: any,
  customerNotes?: string
): Promise<{ order_number: string; order: any; already_existed: boolean }> {
  // Check if order already exists for this payment (prevents duplicates)
  const existingOrder = await getOrderByPaymentIntentId(paymentIntentId)

  if (existingOrder) {
    const orderWithItems = await getOrderWithItems(existingOrder.id)
    return {
      order_number: existingOrder.order_number,
      order: orderWithItems,
      already_existed: true
    }
  }

  // Verify payment with Stripe (manual verification)
  const paymentIntent = await stripe.paymentIntents.retrieve(paymentIntentId)

  if (paymentIntent.status !== 'succeeded') {
    throw new Error(`Payment not completed. Status: ${paymentIntent.status}`)
  }

  // Get user's cart by user ID first
  const userCart = await getCartByUserId(userId)

  if (!userCart) {
    throw new Error('Cart is empty')
  }

  // Get cart items with cart ID
  const cart = await getCartWithItems(userCart.id)

  if (!cart || cart.items.length === 0) {
    throw new Error('Cart is empty')
  }

  // Calculate subtotal
  const subtotal = cart.items.reduce((sum, item) => sum + (parseFloat(item.variant_price?.toString() || '0') * item.quantity), 0)
  const shippingCost = await getShippingCost(subtotal)
  const exchangeRate = await getExchangeRate()

  // Get coupon info from payment intent metadata
  const couponCode = paymentIntent.metadata.coupon_code || null
  let discountAmount = 0
  let couponId: number | null = null

  console.log('[Order Creation] Payment Intent metadata:', JSON.stringify(paymentIntent.metadata))
  console.log('[Order Creation] Coupon code from metadata:', couponCode)

  if (couponCode) {
    // Get coupon details and discount from metadata (already validated during payment intent creation)
    const storedDiscount = parseFloat(paymentIntent.metadata.discount_amount_lkr || '0')
    if (storedDiscount > 0) {
      discountAmount = storedDiscount
      // Get coupon ID for recording usage
      const coupon = await getCouponByCode(couponCode)
      if (coupon) {
        couponId = coupon.id
      }
    }
  }

  // Calculate grand total with discount
  const grandTotal = Math.max(0, subtotal + shippingCost - discountAmount)
  const grandTotalSGD = parseFloat((grandTotal * exchangeRate).toFixed(2))

  console.log('[Order Creation] Final values - couponId:', couponId, 'couponCode:', couponCode, 'discountAmount:', discountAmount)

  // Create order with payment_status = 'paid' (not pending!)
  const { id: orderId, order_number } = await createOrder({
    user_id: userId,
    ...shippingData,
    payment_method: 'stripe',
    payment_last4: '****',
    stripe_payment_intent_id: paymentIntentId,
    subtotal,
    shipping_cost: shippingCost,
    discount_amount: discountAmount,
    coupon_id: couponId,
    coupon_code: couponCode || undefined,
    grand_total: grandTotal,
    exchange_rate_used: exchangeRate,
    grand_total_sgd: grandTotalSGD,
    customer_notes: customerNotes
  })

  // Create order items and prepare stock deduction
  const stockDeductions: { variant_id: number; quantity: number }[] = []

  for (const item of cart.items) {
    const unitPrice = parseFloat(item.variant_price?.toString() || '0')
    const lineTotal = unitPrice * item.quantity

    await createOrderItem({
      order_id: orderId,
      product_id: item.product_id,
      variant_id: item.variant_id,
      product_name: item.product_name || 'Unknown Product',
      product_sku: item.variant_sku || 'N/A',
      variant_details: item.variant_attributes || undefined,
      quantity: item.quantity,
      unit_price: unitPrice,
      line_total: lineTotal
    })

    if (item.variant_id) {
      stockDeductions.push({
        variant_id: item.variant_id,
        quantity: item.quantity
      })
    }
  }

  // Deduct stock
  await deductStock(stockDeductions)

  // Update payment status to paid with charge ID
  await updateOrderPaymentStatus(orderId, 'paid', paymentIntent.latest_charge as string)

  // Record coupon usage if a coupon was applied
  if (couponId && discountAmount > 0) {
    try {
      await recordCouponUsage(couponId, userId, orderId, discountAmount)
    } catch (couponError) {
      // Log but don't fail the order - coupon usage is secondary
      console.error('Failed to record coupon usage:', couponError)
    }
  }

  // Clear cart
  await clearCart(cart.id)

  // Get complete order
  const orderWithItems = await getOrderWithItems(orderId)

  // Send confirmation email (async, don't wait)
  const userDetails = await getUserById(userId)

  if (userDetails && orderWithItems) {
    const orderItems = cart.items.map(item => ({
      product_name: item.product_name || 'Unknown Product',
      quantity: item.quantity,
      unit_price: parseFloat(item.variant_price?.toString() || '0'),
      line_total: parseFloat(item.variant_price?.toString() || '0') * item.quantity
    }))

    emailService.sendOrderConfirmationEmail(
      userDetails.email,
      userDetails.full_name,
      order_number,
      {
        items: orderItems,
        subtotal,
        shipping_cost: shippingCost,
        discount_amount: discountAmount,
        coupon_code: couponCode || undefined,
        grand_total: grandTotal,
        grand_total_sgd: grandTotalSGD,
        shipping_address: {
          full_name: shippingData.shipping_full_name,
          address_line1: shippingData.shipping_address_line1,
          address_line2: shippingData.shipping_address_line2,
          city: shippingData.shipping_city,
          state: shippingData.shipping_state,
          postal_code: shippingData.shipping_postal_code,
          country: shippingData.shipping_country,
          phone: shippingData.shipping_phone
        }
      }
    ).catch(err => console.error('Failed to send order confirmation email:', err))
  }

  return {
    order_number,
    order: orderWithItems,
    already_existed: false
  }
}

/**
 * Place order after successful payment
 * POST /api/checkout/place-order
 *
 * This is the PRIMARY path for order creation (faster than webhook)
 * The webhook serves as a BACKUP in case this request fails
 */
export const placeOrder = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id

    if (!userId) {
      res.status(401).json({ success: false, error: 'Authentication required' })
      return
    }

    const {
      payment_intent_id,
      shipping_address_id,
      shipping_address, // For new address
      customer_notes
    } = req.body

    if (!payment_intent_id) {
      res.status(400).json({ success: false, error: 'Payment intent ID is required' })
      return
    }

    // Build shipping data
    let shippingData: any

    if (shipping_address_id) {
      const address = await getAddressById(shipping_address_id, userId)
      if (!address) {
        res.status(400).json({ success: false, error: 'Invalid shipping address' })
        return
      }
      shippingData = {
        shipping_address_id,
        shipping_full_name: address.full_name,
        shipping_phone: address.phone,
        shipping_address_line1: address.address_line1,
        shipping_address_line2: address.address_line2,
        shipping_city: address.city,
        shipping_state: address.state,
        shipping_postal_code: address.postal_code,
        shipping_country: address.country
      }
    } else if (shipping_address) {
      shippingData = {
        shipping_full_name: shipping_address.full_name,
        shipping_phone: shipping_address.phone,
        shipping_address_line1: shipping_address.address_line1,
        shipping_address_line2: shipping_address.address_line2,
        shipping_city: shipping_address.city,
        shipping_state: shipping_address.state,
        shipping_postal_code: shipping_address.postal_code,
        shipping_country: shipping_address.country || 'Sri Lanka'
      }
    } else {
      res.status(400).json({ success: false, error: 'Shipping address is required' })
      return
    }

    // Create order (or get existing if webhook was faster)
    const result = await createOrderFromPayment(
      payment_intent_id,
      userId,
      shippingData,
      customer_notes
    )

    res.status(201).json({
      success: true,
      message: result.already_existed
        ? 'Order already created'
        : 'Order placed successfully',
      data: {
        order_number: result.order_number,
        order: result.order
      }
    })
  } catch (error: any) {
    console.error('Error placing order:', error)

    if (error.message?.includes('Payment not completed')) {
      res.status(400).json({ success: false, error: error.message })
      return
    }

    res.status(500).json({ success: false, error: 'Failed to place order' })
  }
}

/**
 * Get user's orders
 * GET /api/orders
 */
export const getOrders = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id
    const page = parseInt(req.query.page as string) || 1
    const limit = parseInt(req.query.limit as string) || 10

    if (!userId) {
      res.status(401).json({ success: false, error: 'Authentication required' })
      return
    }

    const { orders, total } = await getOrdersByUserId(userId, page, limit)

    res.status(200).json({
      success: true,
      data: {
        orders,
        pagination: {
          page,
          limit,
          total,
          total_pages: Math.ceil(total / limit)
        }
      }
    })
  } catch (error) {
    console.error('Error getting orders:', error)
    res.status(500).json({ success: false, error: 'Failed to get orders' })
  }
}

/**
 * Get single order details
 * GET /api/orders/:orderNumber
 */
export const getOrderDetails = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id
    const { orderNumber } = req.params

    if (!userId) {
      res.status(401).json({ success: false, error: 'Authentication required' })
      return
    }

    const order = await getOrderByNumber(orderNumber)

    if (!order || order.user_id !== userId) {
      res.status(404).json({ success: false, error: 'Order not found' })
      return
    }

    const orderWithItems = await getOrderWithItems(order.id, userId)

    res.status(200).json({
      success: true,
      data: orderWithItems
    })
  } catch (error) {
    console.error('Error getting order details:', error)
    res.status(500).json({ success: false, error: 'Failed to get order details' })
  }
}

/**
 * Stripe webhook handler
 * POST /api/checkout/webhook
 *
 * This is the BACKUP path for order creation
 * Handles cases where:
 * - User closes browser after payment
 * - Network fails between frontend and backend
 * - Server was temporarily down
 *
 * Stripe retries webhooks for up to 72 hours until success
 */
export const stripeWebhook = async (req: AuthRequest, res: Response): Promise<void> => {
  const sig = req.headers['stripe-signature'] as string
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET

  if (!webhookSecret) {
    console.error('STRIPE_WEBHOOK_SECRET is not configured')
    res.status(500).json({ error: 'Webhook secret not configured' })
    return
  }

  let event: Stripe.Event

  try {
    // Verify webhook signature (SECURITY: prevents fake webhook calls)
    event = stripe.webhooks.constructEvent(req.body, sig, webhookSecret)
  } catch (err: any) {
    console.error('Webhook signature verification failed:', err.message)
    res.status(400).json({ error: `Webhook Error: ${err.message}` })
    return
  }

  // Handle specific events
  try {
    switch (event.type) {
      case 'payment_intent.succeeded': {
        const paymentIntent = event.data.object as Stripe.PaymentIntent
        console.log(`[Webhook] Payment succeeded: ${paymentIntent.id}`)

        // Check if order already exists (created by /place-order)
        const existingOrder = await getOrderByPaymentIntentId(paymentIntent.id)

        if (existingOrder) {
          console.log(`[Webhook] Order already exists: ${existingOrder.order_number}`)
          break
        }

        // Order doesn't exist - create it (user might have closed browser)
        console.log(`[Webhook] Creating order for payment: ${paymentIntent.id}`)

        // Get user ID from metadata
        const userId = parseInt(paymentIntent.metadata.user_id)
        const shippingAddressId = paymentIntent.metadata.shipping_address_id

        if (!userId) {
          console.error('[Webhook] No user_id in payment metadata')
          break
        }

        // Build shipping data from saved address
        let shippingData: any = null

        if (shippingAddressId) {
          const address = await getAddressById(parseInt(shippingAddressId), userId)
          if (address) {
            shippingData = {
              shipping_address_id: parseInt(shippingAddressId),
              shipping_full_name: address.full_name,
              shipping_phone: address.phone,
              shipping_address_line1: address.address_line1,
              shipping_address_line2: address.address_line2,
              shipping_city: address.city,
              shipping_state: address.state,
              shipping_postal_code: address.postal_code,
              shipping_country: address.country
            }
          }
        }

        // If no address in metadata, try to get user's default address
        if (!shippingData) {
          const [defaultAddress] = await query<any[]>(
            'SELECT * FROM addresses WHERE user_id = ? AND is_default = TRUE LIMIT 1',
            [userId]
          )

          if (defaultAddress) {
            shippingData = {
              shipping_address_id: defaultAddress.id,
              shipping_full_name: defaultAddress.full_name,
              shipping_phone: defaultAddress.phone,
              shipping_address_line1: defaultAddress.address_line1,
              shipping_address_line2: defaultAddress.address_line2,
              shipping_city: defaultAddress.city,
              shipping_state: defaultAddress.state,
              shipping_postal_code: defaultAddress.postal_code,
              shipping_country: defaultAddress.country
            }
          } else {
            // Last resort: use placeholder (admin will need to contact customer)
            shippingData = {
              shipping_full_name: 'Address Required',
              shipping_phone: 'N/A',
              shipping_address_line1: 'Please contact customer',
              shipping_address_line2: null,
              shipping_city: 'N/A',
              shipping_state: 'N/A',
              shipping_postal_code: 'N/A',
              shipping_country: 'Sri Lanka'
            }
            console.warn(`[Webhook] No address found for user ${userId}, using placeholder`)
          }
        }

        // Create the order
        try {
          const result = await createOrderFromPayment(
            paymentIntent.id,
            userId,
            shippingData
          )
          console.log(`[Webhook] Order created: ${result.order_number}`)
        } catch (orderError: any) {
          console.error(`[Webhook] Failed to create order:`, orderError.message)
          // Don't throw - we'll handle this manually
          // The payment succeeded, we need to track this
        }

        break
      }

      case 'payment_intent.payment_failed': {
        const paymentIntent = event.data.object as Stripe.PaymentIntent
        console.log(`[Webhook] Payment failed: ${paymentIntent.id}`)
        console.log(`[Webhook] Failure reason: ${paymentIntent.last_payment_error?.message}`)

        // TODO: Could notify admin or send email to customer
        // For now, just log it - the frontend handles the error display
        break
      }

      case 'charge.dispute.created': {
        const dispute = event.data.object as Stripe.Dispute
        console.error(`[Webhook] DISPUTE CREATED: ${dispute.id}`)
        console.error(`[Webhook] Payment Intent: ${dispute.payment_intent}`)
        console.error(`[Webhook] Amount: ${dispute.amount}`)

        // TODO: Alert admin immediately (email, SMS, etc.)
        // This is serious - customer is disputing the charge
        break
      }

      default:
        console.log(`[Webhook] Unhandled event type: ${event.type}`)
    }

    // Always return 200 to acknowledge receipt
    // If we return an error, Stripe will retry (which we don't want for handled events)
    res.status(200).json({ received: true })

  } catch (error: any) {
    console.error(`[Webhook] Error processing event ${event.type}:`, error)
    // Return 500 so Stripe will retry this webhook
    res.status(500).json({ error: 'Webhook processing failed' })
  }
}
