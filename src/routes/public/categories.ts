import { Router } from 'express'
import {
  getCategories,
  getCategory,
  getCategoriesMenu
} from '../../controllers/public/categoryController'

const router = Router()

// Get categories for navigation menu - must come before /:identifier
router.get('/menu', getCategoriesMenu)

// Get all categories
router.get('/', getCategories)

// Get single category with products
router.get('/:identifier', getCategory)

export default router
