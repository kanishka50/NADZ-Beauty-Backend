import { Router } from 'express'
import { authenticate, isAdmin } from '../../middleware/auth'
import {
  getCategories,
  getParents,
  getCategory,
  createNewCategory,
  updateExistingCategory,
  removeCategory,
} from '../../controllers/admin/categoryController'

const router = Router()

// All admin routes require authentication and admin role
router.use(authenticate, isAdmin)

// Get all categories
router.get('/', getCategories)

// Get parent categories only
router.get('/parents', getParents)

// Get category by ID
router.get('/:id', getCategory)

// Create category
router.post('/', createNewCategory)

// Update category
router.put('/:id', updateExistingCategory)

// Delete category
router.delete('/:id', removeCategory)

export default router
