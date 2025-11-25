import { Router } from 'express'
import {
  getProducts,
  getProduct,
  getFeaturedProducts,
  getNewArrivals,
  getBestSellers,
  searchProducts
} from '../../controllers/public/productController'

const router = Router()

// Featured products - must come before /:identifier
router.get('/featured', getFeaturedProducts)

// New arrivals
router.get('/new-arrivals', getNewArrivals)

// Best sellers
router.get('/best-sellers', getBestSellers)

// Search products
router.get('/search', searchProducts)

// Get all products with filters, pagination
router.get('/', getProducts)

// Get single product by ID or slug - must come last
router.get('/:identifier', getProduct)

export default router
