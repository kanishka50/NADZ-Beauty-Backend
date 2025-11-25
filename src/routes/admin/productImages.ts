import { Router } from 'express'
import { authenticate, isAdmin } from '../../middleware/auth'
import {
  uploadSingleImage,
  uploadMultipleImages,
  handleMulterError
} from '../../middleware/upload'
import {
  getImages,
  uploadImage,
  uploadMultipleImages as uploadMultipleImagesController,
  setPrimary,
  reorder,
  deleteImage
} from '../../controllers/admin/productImageController'

const router = Router()

// All routes require admin authentication
router.use(authenticate, isAdmin)

// Get all images for a product
router.get('/:productId/images', getImages)

// Upload single image
router.post(
  '/:productId/images',
  uploadSingleImage,
  handleMulterError,
  uploadImage
)

// Upload multiple images
router.post(
  '/:productId/images/bulk',
  uploadMultipleImages,
  handleMulterError,
  uploadMultipleImagesController
)

// Set image as primary
router.patch('/:productId/images/:imageId/primary', setPrimary)

// Reorder images
router.patch('/:productId/images/reorder', reorder)

// Delete an image
router.delete('/:productId/images/:imageId', deleteImage)

export default router
