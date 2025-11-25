import { Response } from 'express'
import { AuthRequest } from '../../types'
import {
  getVariantsByProductId,
  getVariantById,
  createVariant,
  updateVariant,
  deleteVariant,
  hardDeleteVariant,
  skuExists,
  variantWithAttributesExists,
  generateVariantCombinations,
  getVariantAttributeValues,
} from '../../models/productVariantModel'
import { getProductById } from '../../models/productModel'
import { getProductAttributes } from '../../models/productAttributeModel'
import { successResponse, errorResponse } from '../../utils/response'
import { logAdminActivity } from '../../models/adminModel'

/**
 * Get all variants for a product
 * GET /api/admin/products/:productId/variants
 */
export const getProductVariants = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const productId = parseInt(req.params.productId)

    if (isNaN(productId)) {
      errorResponse(res, 'Invalid product ID', 400)
      return
    }

    // Check if product exists
    const product = await getProductById(productId)
    if (!product) {
      errorResponse(res, 'Product not found', 404)
      return
    }

    // Get product attributes
    const attributes = await getProductAttributes(productId)

    // Get variants with attributes
    const variants = await getVariantsByProductId(productId)

    successResponse(res, { product, attributes, variants })
  } catch (error) {
    console.error('Get product variants error:', error)
    errorResponse(res, 'Failed to fetch variants', 500)
  }
}

/**
 * Get variant by ID
 * GET /api/admin/variants/:id
 */
export const getVariant = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const id = parseInt(req.params.id)

    if (isNaN(id)) {
      errorResponse(res, 'Invalid variant ID', 400)
      return
    }

    const variant = await getVariantById(id)

    if (!variant) {
      errorResponse(res, 'Variant not found', 404)
      return
    }

    // Get attribute values
    const attributeValues = await getVariantAttributeValues(id)

    successResponse(res, { ...variant, attributeValues })
  } catch (error) {
    console.error('Get variant error:', error)
    errorResponse(res, 'Failed to fetch variant', 500)
  }
}

/**
 * Create new variant
 * POST /api/admin/products/:productId/variants
 */
export const createNewVariant = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const productId = parseInt(req.params.productId)
    const {
      sku,
      price,
      compare_at_price,
      cost_price,
      stock_quantity,
      low_stock_threshold,
      weight,
      barcode,
      is_active,
      attributes, // Array of { attribute_id, option_id }
    } = req.body

    if (isNaN(productId)) {
      errorResponse(res, 'Invalid product ID', 400)
      return
    }

    // Check if product exists
    const product = await getProductById(productId)
    if (!product) {
      errorResponse(res, 'Product not found', 404)
      return
    }

    // Validation
    if (!sku || sku.trim().length === 0) {
      errorResponse(res, 'SKU is required', 400)
      return
    }

    if (!price || isNaN(parseFloat(price))) {
      errorResponse(res, 'Valid price is required', 400)
      return
    }

    // Check if SKU already exists
    const skuAlreadyExists = await skuExists(sku.trim())
    if (skuAlreadyExists) {
      errorResponse(res, 'SKU already exists', 400)
      return
    }

    // Check if variant with same attributes already exists
    if (attributes && attributes.length > 0) {
      const exists = await variantWithAttributesExists(productId, attributes)
      if (exists) {
        errorResponse(res, 'Variant with these attribute combinations already exists', 400)
        return
      }
    }

    // Create variant
    const variantId = await createVariant({
      product_id: productId,
      sku: sku.trim(),
      price: parseFloat(price),
      compare_at_price: compare_at_price ? parseFloat(compare_at_price) : undefined,
      cost_price: cost_price ? parseFloat(cost_price) : undefined,
      stock_quantity: stock_quantity ? parseInt(stock_quantity) : undefined,
      low_stock_threshold: low_stock_threshold ? parseInt(low_stock_threshold) : undefined,
      weight: weight ? parseFloat(weight) : undefined,
      barcode: barcode?.trim() || undefined,
      is_active: is_active !== undefined ? is_active : true,
      attributes: attributes || [],
    })

    // Log activity
    if (req.user) {
      await logAdminActivity(
        req.user.id,
        'variant_create',
        `Created variant for product: ${product.name} (SKU: ${sku})`
      )
    }

    const newVariant = await getVariantById(variantId)
    successResponse(res, newVariant, 'Variant created successfully', 201)
  } catch (error: any) {
    console.error('Create variant error:', error)
    console.error('Error message:', error.message)
    console.error('Error stack:', error.stack)
    errorResponse(res, `Failed to create variant: ${error.message || 'Unknown error'}`, 500)
  }
}

/**
 * Update variant
 * PUT /api/admin/variants/:id
 */
export const updateExistingVariant = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const id = parseInt(req.params.id)
    const {
      sku,
      price,
      compare_at_price,
      cost_price,
      stock_quantity,
      low_stock_threshold,
      weight,
      barcode,
      is_active,
      position,
    } = req.body

    if (isNaN(id)) {
      errorResponse(res, 'Invalid variant ID', 400)
      return
    }

    // Check if variant exists
    const existing = await getVariantById(id)
    if (!existing) {
      errorResponse(res, 'Variant not found', 404)
      return
    }

    // Prepare update data
    const updateData: any = {}

    if (sku !== undefined && sku.trim().length > 0) {
      // Check if SKU already exists for another variant
      const skuAlreadyExists = await skuExists(sku.trim(), id)
      if (skuAlreadyExists) {
        errorResponse(res, 'SKU already exists', 400)
        return
      }
      updateData.sku = sku.trim()
    }

    if (price !== undefined) {
      const priceValue = parseFloat(price)
      if (isNaN(priceValue)) {
        errorResponse(res, 'Invalid price', 400)
        return
      }
      updateData.price = priceValue
    }

    if (compare_at_price !== undefined) {
      updateData.compare_at_price = compare_at_price ? parseFloat(compare_at_price) : null
    }

    if (cost_price !== undefined) {
      updateData.cost_price = cost_price ? parseFloat(cost_price) : null
    }

    if (stock_quantity !== undefined) {
      updateData.stock_quantity = parseInt(stock_quantity) || 0
    }

    if (low_stock_threshold !== undefined) {
      updateData.low_stock_threshold = parseInt(low_stock_threshold) || 10
    }

    if (weight !== undefined) {
      updateData.weight = weight ? parseFloat(weight) : null
    }

    if (barcode !== undefined) {
      updateData.barcode = barcode ? barcode.trim() : null
    }

    if (is_active !== undefined) {
      updateData.is_active = is_active
    }

    if (position !== undefined) {
      updateData.position = parseInt(position) || 0
    }

    // Update variant
    await updateVariant(id, updateData)

    // Log activity
    if (req.user) {
      const attributeDesc = Object.entries(existing.attributes)
        .map(([key, value]) => `${key}: ${value}`)
        .join(', ')
      await logAdminActivity(
        req.user.id,
        'variant_update',
        `Updated variant: ${existing.sku} (${attributeDesc || 'No attributes'})`
      )
    }

    const updated = await getVariantById(id)
    successResponse(res, updated, 'Variant updated successfully')
  } catch (error) {
    console.error('Update variant error:', error)
    errorResponse(res, 'Failed to update variant', 500)
  }
}

/**
 * Delete variant
 * DELETE /api/admin/variants/:id
 */
export const removeVariant = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const id = parseInt(req.params.id)
    const hardDelete = req.query.hard === 'true'

    if (isNaN(id)) {
      errorResponse(res, 'Invalid variant ID', 400)
      return
    }

    const variant = await getVariantById(id)
    if (!variant) {
      errorResponse(res, 'Variant not found', 404)
      return
    }

    // Delete variant (soft or hard)
    if (hardDelete) {
      await hardDeleteVariant(id)
    } else {
      await deleteVariant(id)
    }

    // Log activity
    if (req.user) {
      const attributeDesc = Object.entries(variant.attributes)
        .map(([key, value]) => `${key}: ${value}`)
        .join(', ')
      await logAdminActivity(
        req.user.id,
        'variant_delete',
        `Deleted variant: ${variant.sku} (${attributeDesc || 'No attributes'})${hardDelete ? ' (hard delete)' : ''}`
      )
    }

    successResponse(res, null, 'Variant deleted successfully')
  } catch (error) {
    console.error('Delete variant error:', error)
    errorResponse(res, 'Failed to delete variant', 500)
  }
}

/**
 * Generate variant combinations
 * POST /api/admin/products/:productId/variants/generate
 */
export const generateVariants = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const productId = parseInt(req.params.productId)
    const { attributeOptions, baseSku, basePrice } = req.body
    // attributeOptions format: [{ attribute_id: 1, option_ids: [1, 2] }, { attribute_id: 2, option_ids: [3, 4] }]

    if (isNaN(productId)) {
      errorResponse(res, 'Invalid product ID', 400)
      return
    }

    // Check if product exists
    const product = await getProductById(productId)
    if (!product) {
      errorResponse(res, 'Product not found', 404)
      return
    }

    if (!attributeOptions || attributeOptions.length === 0) {
      errorResponse(res, 'Attribute options are required', 400)
      return
    }

    if (!baseSku || !basePrice) {
      errorResponse(res, 'Base SKU and price are required', 400)
      return
    }

    // Generate all combinations
    const combinations = await generateVariantCombinations(productId, attributeOptions)

    successResponse(
      res,
      { combinations, count: combinations.length },
      `Generated ${combinations.length} variant combinations`
    )
  } catch (error) {
    console.error('Generate variants error:', error)
    errorResponse(res, 'Failed to generate variants', 500)
  }
}
