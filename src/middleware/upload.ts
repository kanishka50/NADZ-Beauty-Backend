import multer from 'multer'
import path from 'path'
import fs from 'fs'
import { Request } from 'express'

// Ensure uploads directory exists
const uploadsDir = path.join(process.cwd(), 'uploads')
const productsDir = path.join(uploadsDir, 'products')

if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true })
}

if (!fs.existsSync(productsDir)) {
  fs.mkdirSync(productsDir, { recursive: true })
}

// Allowed file types
const ALLOWED_MIME_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif'
]

const ALLOWED_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp', '.gif']

// Max file size (5MB)
const MAX_FILE_SIZE = 5 * 1024 * 1024

// Configure storage
const storage = multer.diskStorage({
  destination: (_req: Request, _file: Express.Multer.File, cb) => {
    cb(null, productsDir)
  },
  filename: (_req: Request, file: Express.Multer.File, cb) => {
    // Generate unique filename: timestamp-randomstring.extension
    const uniqueSuffix = `${Date.now()}-${Math.random().toString(36).substring(2, 8)}`
    const ext = path.extname(file.originalname).toLowerCase()
    cb(null, `product-${uniqueSuffix}${ext}`)
  }
})

// File filter
const fileFilter = (
  _req: Request,
  file: Express.Multer.File,
  cb: multer.FileFilterCallback
) => {
  // Check MIME type
  if (!ALLOWED_MIME_TYPES.includes(file.mimetype)) {
    cb(new Error(`Invalid file type. Allowed types: ${ALLOWED_EXTENSIONS.join(', ')}`))
    return
  }

  // Check extension
  const ext = path.extname(file.originalname).toLowerCase()
  if (!ALLOWED_EXTENSIONS.includes(ext)) {
    cb(new Error(`Invalid file extension. Allowed extensions: ${ALLOWED_EXTENSIONS.join(', ')}`))
    return
  }

  cb(null, true)
}

// Create multer instance for product images
export const productImageUpload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: MAX_FILE_SIZE,
    files: 10 // Maximum 10 files per upload
  }
})

// Single image upload middleware
export const uploadSingleImage = productImageUpload.single('image')

// Multiple images upload middleware (up to 10)
export const uploadMultipleImages = productImageUpload.array('images', 10)

// Helper to get relative path for database storage
export const getRelativeImagePath = (filename: string): string => {
  return `/uploads/products/${filename}`
}

// Helper to get absolute path for file operations
export const getAbsoluteImagePath = (relativePath: string): string => {
  return path.join(process.cwd(), relativePath)
}

// Helper to delete image file
export const deleteImageFile = (relativePath: string): boolean => {
  try {
    const absolutePath = getAbsoluteImagePath(relativePath)
    if (fs.existsSync(absolutePath)) {
      fs.unlinkSync(absolutePath)
      return true
    }
    return false
  } catch (error) {
    console.error('Error deleting image file:', error)
    return false
  }
}

// Multer error handler middleware
export const handleMulterError = (error: any, _req: any, res: any, next: any) => {
  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({
        success: false,
        error: `File too large. Maximum size is ${MAX_FILE_SIZE / 1024 / 1024}MB`
      })
    }
    if (error.code === 'LIMIT_FILE_COUNT') {
      return res.status(400).json({
        success: false,
        error: 'Too many files. Maximum is 10 files per upload'
      })
    }
    return res.status(400).json({
      success: false,
      error: error.message
    })
  }

  if (error) {
    return res.status(400).json({
      success: false,
      error: error.message || 'File upload error'
    })
  }

  next()
}
