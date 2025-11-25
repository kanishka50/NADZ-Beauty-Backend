import { query } from '../config/database'

export interface ProductImage {
  id: number
  product_id: number
  image_path: string
  is_primary: boolean
  display_order: number
  created_at: Date
}

export interface CreateProductImageInput {
  product_id: number
  image_path: string
  is_primary?: boolean
  display_order?: number
}

/**
 * Get all images for a product
 */
export const getProductImages = async (productId: number): Promise<ProductImage[]> => {
  const sql = `
    SELECT * FROM product_images
    WHERE product_id = ?
    ORDER BY is_primary DESC, display_order ASC, created_at ASC
  `
  return query<ProductImage[]>(sql, [productId])
}

/**
 * Get primary image for a product
 */
export const getPrimaryImage = async (productId: number): Promise<ProductImage | null> => {
  const sql = `
    SELECT * FROM product_images
    WHERE product_id = ? AND is_primary = 1
    LIMIT 1
  `
  const rows = await query<ProductImage[]>(sql, [productId])
  return rows[0] || null
}

/**
 * Get image by ID
 */
export const getImageById = async (imageId: number): Promise<ProductImage | null> => {
  const sql = 'SELECT * FROM product_images WHERE id = ?'
  const rows = await query<ProductImage[]>(sql, [imageId])
  return rows[0] || null
}

/**
 * Create a new product image
 */
export const createProductImage = async (input: CreateProductImageInput): Promise<number> => {
  // If this is set as primary, unset any existing primary images for this product
  if (input.is_primary) {
    await query(
      'UPDATE product_images SET is_primary = 0 WHERE product_id = ?',
      [input.product_id]
    )
  }

  // Get the next display order if not provided
  let displayOrder = input.display_order
  if (displayOrder === undefined) {
    const maxOrderResult = await query<any[]>(
      'SELECT COALESCE(MAX(display_order), -1) + 1 as next_order FROM product_images WHERE product_id = ?',
      [input.product_id]
    )
    displayOrder = maxOrderResult[0]?.next_order || 0
  }

  const sql = `
    INSERT INTO product_images (product_id, image_path, is_primary, display_order)
    VALUES (?, ?, ?, ?)
  `
  const result = await query<any>(sql, [
    input.product_id,
    input.image_path,
    input.is_primary ? 1 : 0,
    displayOrder
  ])

  return result.insertId
}

/**
 * Set an image as primary (and unset others)
 */
export const setImageAsPrimary = async (imageId: number, productId: number): Promise<boolean> => {
  // First, unset all primary images for this product
  await query(
    'UPDATE product_images SET is_primary = 0 WHERE product_id = ?',
    [productId]
  )

  // Then set the specified image as primary
  const result = await query<any>(
    'UPDATE product_images SET is_primary = 1 WHERE id = ? AND product_id = ?',
    [imageId, productId]
  )

  return result.affectedRows > 0
}

/**
 * Update image display order
 */
export const updateImageOrder = async (imageId: number, displayOrder: number): Promise<boolean> => {
  const result = await query<any>(
    'UPDATE product_images SET display_order = ? WHERE id = ?',
    [displayOrder, imageId]
  )
  return result.affectedRows > 0
}

/**
 * Reorder images for a product
 */
export const reorderImages = async (productId: number, imageIds: number[]): Promise<void> => {
  for (let i = 0; i < imageIds.length; i++) {
    await query(
      'UPDATE product_images SET display_order = ? WHERE id = ? AND product_id = ?',
      [i, imageIds[i], productId]
    )
  }
}

/**
 * Delete a product image
 */
export const deleteProductImage = async (imageId: number): Promise<{ deleted: boolean; imagePath: string | null }> => {
  // First get the image path so we can delete the file
  const image = await getImageById(imageId)
  if (!image) {
    return { deleted: false, imagePath: null }
  }

  const result = await query<any>('DELETE FROM product_images WHERE id = ?', [imageId])

  // If we deleted the primary image, set the first remaining image as primary
  if (result.affectedRows > 0 && image.is_primary) {
    await query(
      `UPDATE product_images
       SET is_primary = 1
       WHERE product_id = ?
       ORDER BY display_order ASC
       LIMIT 1`,
      [image.product_id]
    )
  }

  return { deleted: result.affectedRows > 0, imagePath: image.image_path }
}

/**
 * Delete all images for a product
 */
export const deleteAllProductImages = async (productId: number): Promise<string[]> => {
  // Get all image paths first
  const images = await getProductImages(productId)
  const imagePaths = images.map(img => img.image_path)

  // Delete from database
  await query('DELETE FROM product_images WHERE product_id = ?', [productId])

  return imagePaths
}

/**
 * Count images for a product
 */
export const countProductImages = async (productId: number): Promise<number> => {
  const result = await query<any[]>(
    'SELECT COUNT(*) as count FROM product_images WHERE product_id = ?',
    [productId]
  )
  return result[0]?.count || 0
}

/**
 * Check if product has any images
 */
export const productHasImages = async (productId: number): Promise<boolean> => {
  const count = await countProductImages(productId)
  return count > 0
}

/**
 * Get primary images for multiple products (for listings)
 */
export const getPrimaryImagesForProducts = async (productIds: number[]): Promise<Map<number, string>> => {
  if (productIds.length === 0) return new Map()

  const placeholders = productIds.map(() => '?').join(',')
  const sql = `
    SELECT product_id, image_path
    FROM product_images
    WHERE product_id IN (${placeholders}) AND is_primary = 1
  `
  const rows = await query<{ product_id: number; image_path: string }[]>(sql, productIds)

  const imageMap = new Map<number, string>()
  rows.forEach(row => {
    imageMap.set(row.product_id, row.image_path)
  })

  return imageMap
}
