import { Router } from 'express'
import { authenticate, isAdmin } from '../../middleware/auth'
import {
  getBrands,
  getBrand,
  createNewBrand,
  updateExistingBrand,
  removeBrand,
} from '../../controllers/admin/brandController'

const router = Router()

// All admin routes require authentication and admin role
router.use(authenticate, isAdmin)

// Get all brands
router.get('/', getBrands)

// Get brand by ID
router.get('/:id', getBrand)

// Create brand
router.post('/', createNewBrand)

// Update brand
router.put('/:id', updateExistingBrand)

// Delete brand
router.delete('/:id', removeBrand)

export default router
