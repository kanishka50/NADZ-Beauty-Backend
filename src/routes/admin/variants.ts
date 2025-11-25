import { Router } from 'express'
import { authenticate, isAdmin } from '../../middleware/auth'
import {
  getProductVariants,
  getVariant,
  createNewVariant,
  updateExistingVariant,
  removeVariant,
  generateVariants,
} from '../../controllers/admin/productVariantController'

const router = Router()

// All admin routes require authentication and admin role
router.use(authenticate, isAdmin)

// Get all variants for a product
router.get('/products/:productId/variants', getProductVariants)

// Generate variant combinations
router.post('/products/:productId/variants/generate', generateVariants)

// Get variant by ID
router.get('/variants/:id', getVariant)

// Create variant for a product
router.post('/products/:productId/variants', createNewVariant)

// Update variant
router.put('/variants/:id', updateExistingVariant)

// Delete variant (soft delete by default, ?hard=true for hard delete)
router.delete('/variants/:id', removeVariant)

export default router
