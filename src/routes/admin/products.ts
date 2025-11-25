import { Router } from 'express'
import { authenticate, isAdmin } from '../../middleware/auth'
import {
  getProducts,
  getProduct,
  createNewProduct,
  updateExistingProduct,
  removeProduct,
} from '../../controllers/admin/productController'

const router = Router()

// All admin routes require authentication and admin role
router.use(authenticate, isAdmin)

// Get all products
router.get('/', getProducts)

// Get product by ID
router.get('/:id', getProduct)

// Create product
router.post('/', createNewProduct)

// Update product
router.put('/:id', updateExistingProduct)

// Delete product
router.delete('/:id', removeProduct)

export default router
