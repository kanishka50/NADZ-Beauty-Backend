import { Router } from 'express'
import { authenticate, isAdmin } from '../../middleware/auth'
import {
  getAttributes,
  createAttribute,
  updateAttribute,
  deleteAttribute,
  createOption,
  updateOption,
  deleteOption,
} from '../../controllers/admin/productAttributeController'

const router = Router()

// All admin routes require authentication and admin role
router.use(authenticate, isAdmin)

// Product Attribute routes
router.get('/products/:productId/attributes', getAttributes)
router.post('/products/:productId/attributes', createAttribute)
router.put('/attributes/:id', updateAttribute)
router.delete('/attributes/:id', deleteAttribute)

// Attribute Option routes
router.post('/attributes/:attributeId/options', createOption)
router.put('/attribute-options/:id', updateOption)
router.delete('/attribute-options/:id', deleteOption)

export default router
