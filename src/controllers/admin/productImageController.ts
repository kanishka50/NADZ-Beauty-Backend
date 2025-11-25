import { Response } from 'express'
import { AuthRequest } from '../../types'
import {
  getProductImages,
  createProductImage,
  setImageAsPrimary,
  deleteProductImage,
  reorderImages,
  getImageById,
  countProductImages
} from '../../models/productImageModel'
import { getProductById } from '../../models/productModel'
import { getRelativeImagePath, deleteImageFile } from '../../middleware/upload'
import { successResponse, errorResponse } from '../../utils/response'

const MAX_IMAGES_PER_PRODUCT = 10

/**
 * Get all images for a product
 */
export const getImages = async (req: AuthRequest, res: Response) => {
  try {
    const productId = parseInt(req.params.productId)

    if (isNaN(productId)) {
      return errorResponse(res, 'Invalid product ID', 400)
    }

    // Verify product exists
    const product = await getProductById(productId)
    if (!product) {
      return errorResponse(res, 'Product not found', 404)
    }

    const images = await getProductImages(productId)
    successResponse(res, { images, product_id: productId })
  } catch (error) {
    console.error('Error getting product images:', error)
    errorResponse(res, 'Failed to get product images', 500)
  }
}

/**
 * Upload single image
 */
export const uploadImage = async (req: AuthRequest, res: Response) => {
  try {
    const productId = parseInt(req.params.productId)

    if (isNaN(productId)) {
      return errorResponse(res, 'Invalid product ID', 400)
    }

    // Verify product exists
    const product = await getProductById(productId)
    if (!product) {
      return errorResponse(res, 'Product not found', 404)
    }

    // Check if file was uploaded
    if (!req.file) {
      return errorResponse(res, 'No image file provided', 400)
    }

    // Check image count limit
    const currentCount = await countProductImages(productId)
    if (currentCount >= MAX_IMAGES_PER_PRODUCT) {
      // Delete the uploaded file since we can't use it
      deleteImageFile(getRelativeImagePath(req.file.filename))
      return errorResponse(res, `Maximum ${MAX_IMAGES_PER_PRODUCT} images allowed per product`, 400)
    }

    // Get relative path for database
    const imagePath = getRelativeImagePath(req.file.filename)

    // Check if this should be primary (first image or explicitly set)
    const isPrimary = req.body.is_primary === 'true' || req.body.is_primary === true || currentCount === 0

    // Save to database
    const imageId = await createProductImage({
      product_id: productId,
      image_path: imagePath,
      is_primary: isPrimary
    })

    // Get the created image
    const image = await getImageById(imageId)

    successResponse(res, { image }, 'Image uploaded successfully')
  } catch (error) {
    console.error('Error uploading image:', error)
    // Clean up file if database insert failed
    if (req.file) {
      deleteImageFile(getRelativeImagePath(req.file.filename))
    }
    errorResponse(res, 'Failed to upload image', 500)
  }
}

/**
 * Upload multiple images
 */
export const uploadMultipleImages = async (req: AuthRequest, res: Response) => {
  try {
    const productId = parseInt(req.params.productId)

    if (isNaN(productId)) {
      return errorResponse(res, 'Invalid product ID', 400)
    }

    // Verify product exists
    const product = await getProductById(productId)
    if (!product) {
      return errorResponse(res, 'Product not found', 404)
    }

    // Check if files were uploaded
    const files = req.files as Express.Multer.File[]
    if (!files || files.length === 0) {
      return errorResponse(res, 'No image files provided', 400)
    }

    // Check image count limit
    const currentCount = await countProductImages(productId)
    const availableSlots = MAX_IMAGES_PER_PRODUCT - currentCount

    if (availableSlots <= 0) {
      // Delete all uploaded files
      files.forEach(file => deleteImageFile(getRelativeImagePath(file.filename)))
      return errorResponse(res, `Maximum ${MAX_IMAGES_PER_PRODUCT} images allowed per product`, 400)
    }

    // Only process up to available slots
    const filesToProcess = files.slice(0, availableSlots)
    const skippedCount = files.length - filesToProcess.length

    // Delete extra files that won't be used
    if (skippedCount > 0) {
      files.slice(availableSlots).forEach(file => deleteImageFile(getRelativeImagePath(file.filename)))
    }

    // Save images to database
    const uploadedImages = []
    for (let i = 0; i < filesToProcess.length; i++) {
      const file = filesToProcess[i]
      const imagePath = getRelativeImagePath(file.filename)

      // First image becomes primary if no existing images
      const isPrimary = currentCount === 0 && i === 0

      const imageId = await createProductImage({
        product_id: productId,
        image_path: imagePath,
        is_primary: isPrimary
      })

      const image = await getImageById(imageId)
      if (image) uploadedImages.push(image)
    }

    const message = skippedCount > 0
      ? `${uploadedImages.length} images uploaded. ${skippedCount} skipped (limit reached)`
      : `${uploadedImages.length} images uploaded successfully`

    successResponse(res, { images: uploadedImages, skipped: skippedCount }, message)
  } catch (error) {
    console.error('Error uploading multiple images:', error)
    // Clean up files if error occurred
    const files = req.files as Express.Multer.File[]
    if (files) {
      files.forEach(file => deleteImageFile(getRelativeImagePath(file.filename)))
    }
    errorResponse(res, 'Failed to upload images', 500)
  }
}

/**
 * Set image as primary
 */
export const setPrimary = async (req: AuthRequest, res: Response) => {
  try {
    const productId = parseInt(req.params.productId)
    const imageId = parseInt(req.params.imageId)

    if (isNaN(productId) || isNaN(imageId)) {
      return errorResponse(res, 'Invalid product or image ID', 400)
    }

    // Verify image exists and belongs to product
    const image = await getImageById(imageId)
    if (!image || image.product_id !== productId) {
      return errorResponse(res, 'Image not found', 404)
    }

    await setImageAsPrimary(imageId, productId)

    // Get updated images
    const images = await getProductImages(productId)
    successResponse(res, { images }, 'Primary image updated')
  } catch (error) {
    console.error('Error setting primary image:', error)
    errorResponse(res, 'Failed to update primary image', 500)
  }
}

/**
 * Reorder images
 */
export const reorder = async (req: AuthRequest, res: Response) => {
  try {
    const productId = parseInt(req.params.productId)
    const { image_ids } = req.body

    if (isNaN(productId)) {
      return errorResponse(res, 'Invalid product ID', 400)
    }

    if (!Array.isArray(image_ids) || image_ids.length === 0) {
      return errorResponse(res, 'image_ids array is required', 400)
    }

    // Verify all IDs are valid numbers
    const validIds = image_ids.every(id => typeof id === 'number' && !isNaN(id))
    if (!validIds) {
      return errorResponse(res, 'All image_ids must be valid numbers', 400)
    }

    await reorderImages(productId, image_ids)

    // Get updated images
    const images = await getProductImages(productId)
    successResponse(res, { images }, 'Images reordered successfully')
  } catch (error) {
    console.error('Error reordering images:', error)
    errorResponse(res, 'Failed to reorder images', 500)
  }
}

/**
 * Delete an image
 */
export const deleteImage = async (req: AuthRequest, res: Response) => {
  try {
    const productId = parseInt(req.params.productId)
    const imageId = parseInt(req.params.imageId)

    if (isNaN(productId) || isNaN(imageId)) {
      return errorResponse(res, 'Invalid product or image ID', 400)
    }

    // Verify image exists and belongs to product
    const image = await getImageById(imageId)
    if (!image || image.product_id !== productId) {
      return errorResponse(res, 'Image not found', 404)
    }

    // Delete from database
    const { deleted, imagePath } = await deleteProductImage(imageId)

    if (deleted && imagePath) {
      // Delete file from filesystem
      deleteImageFile(imagePath)
    }

    // Get remaining images
    const images = await getProductImages(productId)
    successResponse(res, { images }, 'Image deleted successfully')
  } catch (error) {
    console.error('Error deleting image:', error)
    errorResponse(res, 'Failed to delete image', 500)
  }
}
