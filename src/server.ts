import express, { Application } from 'express'
import cors from 'cors'
import helmet from 'helmet'
import compression from 'compression'
import morgan from 'morgan'
import dotenv from 'dotenv'
import rateLimit from 'express-rate-limit'
import { testConnection } from './config/database'
import { errorHandler, notFound } from './middleware/errorHandler'

// Import public routes
import publicAuthRoutes from './routes/public/auth'
import publicProductRoutes from './routes/public/products'
import publicCategoryRoutes from './routes/public/categories'
import publicBrandRoutes from './routes/public/brands'
import publicCurrencyRoutes from './routes/public/currency'
import publicReviewRoutes from './routes/public/reviews'
import cartRoutes from './routes/cart'
import wishlistRoutes from './routes/wishlist'
import addressRoutes from './routes/addresses'
import checkoutRoutes from './routes/checkout'
import orderRoutes from './routes/orders'
import couponRoutes from './routes/coupons'

// Import customer routes
import customerOrderRoutes from './routes/customer/orders'
import customerProfileRoutes from './routes/customer/profile'

// Import admin routes
import adminAuthRoutes from './routes/admin/auth'
import adminProductRoutes from './routes/admin/products'
import adminVariantRoutes from './routes/admin/variants'
import adminAttributeRoutes from './routes/admin/attributes'
import adminOrderRoutes from './routes/admin/orders'
import adminCategoryRoutes from './routes/admin/categories'
import adminBrandRoutes from './routes/admin/brands'
import adminCurrencyRoutes from './routes/admin/currency'
import adminDashboardRoutes from './routes/admin/dashboard'
import adminCouponRoutes from './routes/admin/coupons'
import adminProductImageRoutes from './routes/admin/productImages'
import adminInventoryRoutes from './routes/admin/inventory'
import adminReviewRoutes from './routes/admin/reviews'
import adminAnalyticsRoutes from './routes/admin/analytics'

dotenv.config()

const app: Application = express()
const PORT = process.env.PORT || 5000
const API_PREFIX = process.env.API_PREFIX || '/api'

// Rate limiting
const limiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '900000'), // 15 minutes
  max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '100'),
  message: 'Too many requests from this IP, please try again later.',
})

// Middleware
app.use(helmet())
app.use(cors({
  origin: process.env.CORS_ORIGINS?.split(',') || 'http://localhost:3000',
  credentials: true,
}))
app.use(compression())

// Stripe webhook needs raw body for signature verification
app.use(`${API_PREFIX}/checkout/webhook`, express.raw({ type: 'application/json' }))

// JSON parsing for all other routes
app.use(express.json({ limit: '10mb' }))
app.use(express.urlencoded({ extended: true, limit: '10mb' }))
app.use(morgan(process.env.NODE_ENV === 'development' ? 'dev' : 'combined'))
app.use('/api/', limiter)

// Static files
app.use('/uploads', express.static('uploads'))

// Health check
app.get('/health', (_req, res) => {
  res.status(200).json({
    success: true,
    message: 'Server is healthy',
    timestamp: new Date().toISOString(),
  })
})

// Public API Routes
app.use(`${API_PREFIX}/auth`, publicAuthRoutes)
app.use(`${API_PREFIX}/products`, publicProductRoutes)
app.use(`${API_PREFIX}/categories`, publicCategoryRoutes)
app.use(`${API_PREFIX}/brands`, publicBrandRoutes)
app.use(`${API_PREFIX}/currency`, publicCurrencyRoutes)
app.use(`${API_PREFIX}/cart`, cartRoutes)
app.use(`${API_PREFIX}/wishlist`, wishlistRoutes)
app.use(`${API_PREFIX}/addresses`, addressRoutes)
app.use(`${API_PREFIX}/checkout`, checkoutRoutes)
app.use(`${API_PREFIX}/orders`, orderRoutes)
app.use(`${API_PREFIX}/coupons`, couponRoutes)
app.use(`${API_PREFIX}/reviews`, publicReviewRoutes)

// Customer API Routes
app.use(`${API_PREFIX}/customer/orders`, customerOrderRoutes)
app.use(`${API_PREFIX}/customer/profile`, customerProfileRoutes)

// Admin API Routes
app.use(`${API_PREFIX}/admin/auth`, adminAuthRoutes)
app.use(`${API_PREFIX}/admin/products`, adminProductRoutes)
app.use(`${API_PREFIX}/admin`, adminVariantRoutes)
app.use(`${API_PREFIX}/admin`, adminAttributeRoutes)
app.use(`${API_PREFIX}/admin/orders`, adminOrderRoutes)
app.use(`${API_PREFIX}/admin/categories`, adminCategoryRoutes)
app.use(`${API_PREFIX}/admin/brands`, adminBrandRoutes)
app.use(`${API_PREFIX}/admin/currency`, adminCurrencyRoutes)
app.use(`${API_PREFIX}/admin/dashboard`, adminDashboardRoutes)
app.use(`${API_PREFIX}/admin/coupons`, adminCouponRoutes)
app.use(`${API_PREFIX}/admin/products`, adminProductImageRoutes)
app.use(`${API_PREFIX}/admin/inventory`, adminInventoryRoutes)
app.use(`${API_PREFIX}/admin/reviews`, adminReviewRoutes)
app.use(`${API_PREFIX}/admin/analytics`, adminAnalyticsRoutes)

// Error handling
app.use(notFound)
app.use(errorHandler)

// Start server
const startServer = async (): Promise<void> => {
  try {
    // Test database connection
    await testConnection()

    // Start listening
    app.listen(PORT, () => {
      console.log(`🚀 Server running on port ${PORT}`)
      console.log(`📝 Environment: ${process.env.NODE_ENV || 'development'}`)
      console.log(`🌐 API URL: http://localhost:${PORT}${API_PREFIX}`)
    })
  } catch (error) {
    console.error('Failed to start server:', error)
    process.exit(1)
  }
}

startServer()

export default app
