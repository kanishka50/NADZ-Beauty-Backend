import { Response } from 'express'
import { AuthRequest } from '../../types'
import {
  getAllProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
  productSlugExists,
} from '../../models/productModel'
import { generateSlug } from '../../utils/slug'
import { successResponse, errorResponse } from '../../utils/response'
import { logAdminActivity } from '../../models/adminModel'

/**
 * Get all products
 * GET /api/admin/products
 */
export const getProducts = async (
  _req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const products = await getAllProducts()
    successResponse(res, products)
  } catch (error) {
    console.error('Get products error:', error)
    errorResponse(res, 'Failed to fetch products', 500)
  }
}

/**
 * Get product by ID
 * GET /api/admin/products/:id
 */
export const getProduct = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const id = parseInt(req.params.id)

    if (isNaN(id)) {
      errorResponse(res, 'Invalid product ID', 400)
      return
    }

    const product = await getProductById(id)

    if (!product) {
      errorResponse(res, 'Product not found', 404)
      return
    }

    successResponse(res, product)
  } catch (error) {
    console.error('Get product error:', error)
    errorResponse(res, 'Failed to fetch product', 500)
  }
}

/**
 * Create new product
 * POST /api/admin/products
 */
export const createNewProduct = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const {
      brand_id,
      category_id,
      subcategory_id,
      name,
      description,
      key_ingredients,
      usage_instructions,
      is_active,
      is_featured,
      is_new_arrival,
      new_arrival_until,
      meta_title,
      meta_description,
    } = req.body

    // Validation
    if (!name || name.trim().length === 0) {
      errorResponse(res, 'Product name is required', 400)
      return
    }

    if (!brand_id || isNaN(parseInt(brand_id))) {
      errorResponse(res, 'Valid brand is required', 400)
      return
    }

    if (!category_id || isNaN(parseInt(category_id))) {
      errorResponse(res, 'Valid category is required', 400)
      return
    }

    // Generate slug from name
    const slug = generateSlug(name)

    // Check if slug already exists
    const slugExists = await productSlugExists(slug)
    if (slugExists) {
      errorResponse(res, 'Product with this name already exists', 400)
      return
    }

    // Generate SKU from brand and product name
    const timestamp = Date.now().toString().slice(-6)
    const sku = `${slug.slice(0, 10).toUpperCase()}-${timestamp}`

    // Create product
    const productId = await createProduct({
      brand_id: parseInt(brand_id),
      category_id: parseInt(category_id),
      subcategory_id: subcategory_id ? parseInt(subcategory_id) : undefined,
      name: name.trim(),
      slug,
      sku,
      description: description?.trim() || undefined,
      key_ingredients: key_ingredients?.trim() || undefined,
      usage_instructions: usage_instructions?.trim() || undefined,
      is_active: is_active !== undefined ? is_active : true,
      is_featured: is_featured !== undefined ? is_featured : false,
      is_new_arrival: is_new_arrival !== undefined ? is_new_arrival : false,
      new_arrival_until: new_arrival_until ? new Date(new_arrival_until) : undefined,
      meta_title: meta_title?.trim() || undefined,
      meta_description: meta_description?.trim() || undefined,
    })

    // Log activity
    if (req.user) {
      await logAdminActivity(
        req.user.id,
        'product_create',
        `Created product: ${name}`
      )
    }

    const product = await getProductById(productId)
    successResponse(res, product, 'Product created successfully', 201)
  } catch (error) {
    console.error('Create product error:', error)
    errorResponse(res, 'Failed to create product', 500)
  }
}

/**
 * Update product
 * PUT /api/admin/products/:id
 */
export const updateExistingProduct = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const id = parseInt(req.params.id)
    const {
      brand_id,
      category_id,
      subcategory_id,
      name,
      sku,
      description,
      key_ingredients,
      usage_instructions,
      is_active,
      is_featured,
      is_new_arrival,
      new_arrival_until,
      meta_title,
      meta_description,
    } = req.body

    if (isNaN(id)) {
      errorResponse(res, 'Invalid product ID', 400)
      return
    }

    // Check if product exists
    const existing = await getProductById(id)
    if (!existing) {
      errorResponse(res, 'Product not found', 404)
      return
    }

    // Prepare update data
    const updateData: any = {}

    if (brand_id !== undefined) {
      if (isNaN(parseInt(brand_id))) {
        errorResponse(res, 'Invalid brand ID', 400)
        return
      }
      updateData.brand_id = parseInt(brand_id)
    }

    if (category_id !== undefined) {
      if (isNaN(parseInt(category_id))) {
        errorResponse(res, 'Invalid category ID', 400)
        return
      }
      updateData.category_id = parseInt(category_id)
    }

    if (subcategory_id !== undefined) {
      updateData.subcategory_id = subcategory_id ? parseInt(subcategory_id) : null
    }

    if (name !== undefined && name.trim().length > 0) {
      updateData.name = name.trim()
      updateData.slug = generateSlug(name)

      // Check if new slug already exists (excluding current product)
      const slugExists = await productSlugExists(updateData.slug, id)
      if (slugExists) {
        errorResponse(res, 'Product with this name already exists', 400)
        return
      }
    }

    if (sku !== undefined && sku.trim().length > 0) {
      updateData.sku = sku.trim()
    }

    if (description !== undefined) {
      updateData.description = description ? description.trim() : null
    }

    if (key_ingredients !== undefined) {
      updateData.key_ingredients = key_ingredients ? key_ingredients.trim() : null
    }

    if (usage_instructions !== undefined) {
      updateData.usage_instructions = usage_instructions ? usage_instructions.trim() : null
    }

    if (is_active !== undefined) {
      updateData.is_active = is_active
    }

    if (is_featured !== undefined) {
      updateData.is_featured = is_featured
    }

    if (is_new_arrival !== undefined) {
      updateData.is_new_arrival = is_new_arrival
    }

    if (new_arrival_until !== undefined) {
      updateData.new_arrival_until = new_arrival_until ? new Date(new_arrival_until) : null
    }

    if (meta_title !== undefined) {
      updateData.meta_title = meta_title ? meta_title.trim() : null
    }

    if (meta_description !== undefined) {
      updateData.meta_description = meta_description ? meta_description.trim() : null
    }

    // Update product
    await updateProduct(id, updateData)

    // Log activity
    if (req.user) {
      await logAdminActivity(
        req.user.id,
        'product_update',
        `Updated product: ${updateData.name || existing.name}`
      )
    }

    const updated = await getProductById(id)
    successResponse(res, updated, 'Product updated successfully')
  } catch (error) {
    console.error('Update product error:', error)
    errorResponse(res, 'Failed to update product', 500)
  }
}

/**
 * Delete product
 * DELETE /api/admin/products/:id
 */
export const removeProduct = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const id = parseInt(req.params.id)

    if (isNaN(id)) {
      errorResponse(res, 'Invalid product ID', 400)
      return
    }

    const product = await getProductById(id)
    if (!product) {
      errorResponse(res, 'Product not found', 404)
      return
    }

    // Soft delete
    await deleteProduct(id)

    // Log activity
    if (req.user) {
      await logAdminActivity(
        req.user.id,
        'product_delete',
        `Deleted product: ${product.name}`
      )
    }

    successResponse(res, null, 'Product deleted successfully')
  } catch (error) {
    console.error('Delete product error:', error)
    errorResponse(res, 'Failed to delete product', 500)
  }
}
