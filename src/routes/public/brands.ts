import { Router } from 'express'
import {
  getBrands,
  getBrand,
  getFeaturedBrands
} from '../../controllers/public/brandController'

const router = Router()

// Get featured brands - must come before /:identifier
router.get('/featured', getFeaturedBrands)

// Get all brands
router.get('/', getBrands)

// Get single brand with products
router.get('/:identifier', getBrand)

export default router
