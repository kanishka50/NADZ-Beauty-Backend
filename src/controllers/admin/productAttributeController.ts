import { Response } from 'express'
import { AuthRequest } from '../../types'
import {
  getProductAttributes,
  getAttributeById,
  createProductAttribute,
  updateProductAttribute,
  deleteProductAttribute,
  createAttributeOption,
  updateAttributeOption,
  deleteAttributeOption,
  attributeNameExists,
  optionValueExists,
} from '../../models/productAttributeModel'
import { getProductById } from '../../models/productModel'
import { successResponse, errorResponse } from '../../utils/response'
import { logAdminActivity } from '../../models/adminModel'

/**
 * Get all attributes for a product with their options
 * GET /api/admin/products/:productId/attributes
 */
export const getAttributes = async (req: AuthRequest, res: Response): Promise<void> => {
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

    const attributes = await getProductAttributes(productId)
    successResponse(res, { product, attributes })
  } catch (error) {
    console.error('Get attributes error:', error)
    errorResponse(res, 'Failed to fetch attributes', 500)
  }
}

/**
 * Create new product attribute
 * POST /api/admin/products/:productId/attributes
 */
export const createAttribute = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const productId = parseInt(req.params.productId)
    const { attribute_name, display_order } = req.body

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
    if (!attribute_name || attribute_name.trim().length === 0) {
      errorResponse(res, 'Attribute name is required', 400)
      return
    }

    // Check if attribute name already exists for this product
    const exists = await attributeNameExists(productId, attribute_name.trim())
    if (exists) {
      errorResponse(res, 'Attribute with this name already exists for this product', 400)
      return
    }

    // Create attribute
    const attributeId = await createProductAttribute({
      product_id: productId,
      attribute_name: attribute_name.trim(),
      display_order: display_order ? parseInt(display_order) : undefined,
    })

    // Log activity
    if (req.user) {
      await logAdminActivity(
        req.user.id,
        'attribute_create',
        `Created attribute "${attribute_name}" for product: ${product.name}`
      )
    }

    const newAttribute = await getAttributeById(attributeId)
    successResponse(res, newAttribute, 'Attribute created successfully', 201)
  } catch (error) {
    console.error('Create attribute error:', error)
    errorResponse(res, 'Failed to create attribute', 500)
  }
}

/**
 * Update product attribute
 * PUT /api/admin/attributes/:id
 */
export const updateAttribute = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const id = parseInt(req.params.id)
    const { attribute_name, display_order } = req.body

    if (isNaN(id)) {
      errorResponse(res, 'Invalid attribute ID', 400)
      return
    }

    // Check if attribute exists
    const existing = await getAttributeById(id)
    if (!existing) {
      errorResponse(res, 'Attribute not found', 404)
      return
    }

    // Prepare update data
    const updateData: any = {}

    if (attribute_name !== undefined && attribute_name.trim().length > 0) {
      // Check if new name already exists for this product
      const exists = await attributeNameExists(
        existing.product_id,
        attribute_name.trim(),
        id
      )
      if (exists) {
        errorResponse(res, 'Attribute with this name already exists for this product', 400)
        return
      }
      updateData.attribute_name = attribute_name.trim()
    }

    if (display_order !== undefined) {
      updateData.display_order = parseInt(display_order) || 0
    }

    if (Object.keys(updateData).length === 0) {
      errorResponse(res, 'No valid fields to update', 400)
      return
    }

    // Update attribute
    await updateProductAttribute(id, updateData)

    // Log activity
    if (req.user) {
      await logAdminActivity(
        req.user.id,
        'attribute_update',
        `Updated attribute: ${updateData.attribute_name || existing.attribute_name}`
      )
    }

    const updated = await getAttributeById(id)
    successResponse(res, updated, 'Attribute updated successfully')
  } catch (error) {
    console.error('Update attribute error:', error)
    errorResponse(res, 'Failed to update attribute', 500)
  }
}

/**
 * Delete product attribute
 * DELETE /api/admin/attributes/:id
 */
export const deleteAttribute = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const id = parseInt(req.params.id)

    if (isNaN(id)) {
      errorResponse(res, 'Invalid attribute ID', 400)
      return
    }

    const attribute = await getAttributeById(id)
    if (!attribute) {
      errorResponse(res, 'Attribute not found', 404)
      return
    }

    // Delete attribute (cascade will delete options and variant_attribute_values)
    await deleteProductAttribute(id)

    // Log activity
    if (req.user) {
      await logAdminActivity(
        req.user.id,
        'attribute_delete',
        `Deleted attribute: ${attribute.attribute_name}`
      )
    }

    successResponse(res, null, 'Attribute deleted successfully')
  } catch (error) {
    console.error('Delete attribute error:', error)
    errorResponse(res, 'Failed to delete attribute', 500)
  }
}

/**
 * Create attribute option
 * POST /api/admin/attributes/:attributeId/options
 */
export const createOption = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const attributeId = parseInt(req.params.attributeId)
    const { option_value, display_order } = req.body

    if (isNaN(attributeId)) {
      errorResponse(res, 'Invalid attribute ID', 400)
      return
    }

    // Check if attribute exists
    const attribute = await getAttributeById(attributeId)
    if (!attribute) {
      errorResponse(res, 'Attribute not found', 404)
      return
    }

    // Validation
    if (!option_value || option_value.trim().length === 0) {
      errorResponse(res, 'Option value is required', 400)
      return
    }

    // Check if option value already exists for this attribute
    const exists = await optionValueExists(attributeId, option_value.trim())
    if (exists) {
      errorResponse(res, 'Option with this value already exists for this attribute', 400)
      return
    }

    // Create option
    const optionId = await createAttributeOption({
      attribute_id: attributeId,
      option_value: option_value.trim(),
      display_order: display_order ? parseInt(display_order) : undefined,
    })

    // Log activity
    if (req.user) {
      await logAdminActivity(
        req.user.id,
        'attribute_option_create',
        `Created option "${option_value}" for attribute: ${attribute.attribute_name}`
      )
    }

    successResponse(res, { id: optionId }, 'Option created successfully', 201)
  } catch (error) {
    console.error('Create option error:', error)
    errorResponse(res, 'Failed to create option', 500)
  }
}

/**
 * Update attribute option
 * PUT /api/admin/attribute-options/:id
 */
export const updateOption = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const id = parseInt(req.params.id)
    const { option_value, display_order, attribute_id } = req.body

    if (isNaN(id)) {
      errorResponse(res, 'Invalid option ID', 400)
      return
    }

    // For validation, we need the attribute_id
    if (!attribute_id) {
      errorResponse(res, 'Attribute ID is required', 400)
      return
    }

    const attributeId = parseInt(attribute_id)

    // Prepare update data
    const updateData: any = {}

    if (option_value !== undefined && option_value.trim().length > 0) {
      // Check if new value already exists for this attribute
      const exists = await optionValueExists(attributeId, option_value.trim(), id)
      if (exists) {
        errorResponse(res, 'Option with this value already exists for this attribute', 400)
        return
      }
      updateData.option_value = option_value.trim()
    }

    if (display_order !== undefined) {
      updateData.display_order = parseInt(display_order) || 0
    }

    if (Object.keys(updateData).length === 0) {
      errorResponse(res, 'No valid fields to update', 400)
      return
    }

    // Update option
    await updateAttributeOption(id, updateData)

    // Log activity
    if (req.user) {
      await logAdminActivity(
        req.user.id,
        'attribute_option_update',
        `Updated option to: ${updateData.option_value || 'option'}`
      )
    }

    successResponse(res, null, 'Option updated successfully')
  } catch (error) {
    console.error('Update option error:', error)
    errorResponse(res, 'Failed to update option', 500)
  }
}

/**
 * Delete attribute option
 * DELETE /api/admin/attribute-options/:id
 */
export const deleteOption = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const id = parseInt(req.params.id)

    if (isNaN(id)) {
      errorResponse(res, 'Invalid option ID', 400)
      return
    }

    // Delete option (cascade will delete variant_attribute_values)
    await deleteAttributeOption(id)

    // Log activity
    if (req.user) {
      await logAdminActivity(req.user.id, 'attribute_option_delete', `Deleted option ID: ${id}`)
    }

    successResponse(res, null, 'Option deleted successfully')
  } catch (error) {
    console.error('Delete option error:', error)
    errorResponse(res, 'Failed to delete option', 500)
  }
}
