import { Router } from 'express'
import {
  getCheckoutSummary,
  createPaymentIntent,
  placeOrder,
  stripeWebhook
} from '../controllers/checkoutController'
import { authenticate } from '../middleware/auth'

const router = Router()

// Authenticated routes
router.get('/summary', authenticate, getCheckoutSummary)
router.post('/create-payment-intent', authenticate, createPaymentIntent)
router.post('/place-order', authenticate, placeOrder)

// Webhook (no auth - uses Stripe signature)
router.post('/webhook', stripeWebhook)

export default router
