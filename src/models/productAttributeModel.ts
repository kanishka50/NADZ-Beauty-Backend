import { query } from '../config/database'
import { OkPacket } from '../types'

export interface ProductAttribute {
  id: number
  product_id: number
  attribute_name: string
  display_order: number
  created_at: Date
  updated_at: Date
}

export interface AttributeOption {
  id: number
  attribute_id: number
  option_value: string
  display_order: number
  created_at: Date
  updated_at: Date
}

export interface ProductAttributeWithOptions extends ProductAttribute {
  options: AttributeOption[]
}

/**
 * Get all attributes for a product with their options
 */
export const getProductAttributes = async (productId: number): Promise<ProductAttributeWithOptions[]> => {
  // Get attributes
  const attributesSql = `
    SELECT * FROM product_attributes
    WHERE product_id = ?
    ORDER BY display_order, attribute_name
  `
  const attributes = await query<ProductAttribute[]>(attributesSql, [productId])

  // Get options for each attribute
  const result: ProductAttributeWithOptions[] = []
  for (const attr of attributes) {
    const optionsSql = `
      SELECT * FROM attribute_options
      WHERE attribute_id = ?
      ORDER BY display_order, option_value
    `
    const options = await query<AttributeOption[]>(optionsSql, [attr.id])
    result.push({ ...attr, options })
  }

  return result
}

/**
 * Get attribute by ID
 */
export const getAttributeById = async (id: number): Promise<ProductAttribute | null> => {
  const sql = 'SELECT * FROM product_attributes WHERE id = ?'
  const attributes = await query<ProductAttribute[]>(sql, [id])
  return attributes.length > 0 ? attributes[0] : null
}

/**
 * Create product attribute
 */
export const createProductAttribute = async (data: {
  product_id: number
  attribute_name: string
  display_order?: number
}): Promise<number> => {
  const sql = `
    INSERT INTO product_attributes (product_id, attribute_name, display_order)
    VALUES (?, ?, ?)
  `
  const result = await query<OkPacket>(sql, [
    data.product_id,
    data.attribute_name,
    data.display_order || 0,
  ])
  return result.insertId
}

/**
 * Update product attribute
 */
export const updateProductAttribute = async (
  id: number,
  data: {
    attribute_name?: string
    display_order?: number
  }
): Promise<void> => {
  const fields: string[] = []
  const values: any[] = []

  if (data.attribute_name !== undefined) {
    fields.push('attribute_name = ?')
    values.push(data.attribute_name)
  }
  if (data.display_order !== undefined) {
    fields.push('display_order = ?')
    values.push(data.display_order)
  }

  if (fields.length === 0) return

  values.push(id)
  const sql = `UPDATE product_attributes SET ${fields.join(', ')}, updated_at = NOW() WHERE id = ?`
  await query(sql, values)
}

/**
 * Delete product attribute
 */
export const deleteProductAttribute = async (id: number): Promise<void> => {
  const sql = 'DELETE FROM product_attributes WHERE id = ?'
  await query(sql, [id])
}

/**
 * Create attribute option
 */
export const createAttributeOption = async (data: {
  attribute_id: number
  option_value: string
  display_order?: number
}): Promise<number> => {
  const sql = `
    INSERT INTO attribute_options (attribute_id, option_value, display_order)
    VALUES (?, ?, ?)
  `
  const result = await query<OkPacket>(sql, [
    data.attribute_id,
    data.option_value,
    data.display_order || 0,
  ])
  return result.insertId
}

/**
 * Update attribute option
 */
export const updateAttributeOption = async (
  id: number,
  data: {
    option_value?: string
    display_order?: number
  }
): Promise<void> => {
  const fields: string[] = []
  const values: any[] = []

  if (data.option_value !== undefined) {
    fields.push('option_value = ?')
    values.push(data.option_value)
  }
  if (data.display_order !== undefined) {
    fields.push('display_order = ?')
    values.push(data.display_order)
  }

  if (fields.length === 0) return

  values.push(id)
  const sql = `UPDATE attribute_options SET ${fields.join(', ')}, updated_at = NOW() WHERE id = ?`
  await query(sql, values)
}

/**
 * Delete attribute option
 */
export const deleteAttributeOption = async (id: number): Promise<void> => {
  const sql = 'DELETE FROM attribute_options WHERE id = ?'
  await query(sql, [id])
}

/**
 * Check if attribute name exists for product
 */
export const attributeNameExists = async (
  productId: number,
  attributeName: string,
  excludeId?: number
): Promise<boolean> => {
  let sql = 'SELECT COUNT(*) as count FROM product_attributes WHERE product_id = ? AND attribute_name = ?'
  const params: any[] = [productId, attributeName]

  if (excludeId) {
    sql += ' AND id != ?'
    params.push(excludeId)
  }

  const result = await query<Array<{ count: number }>>(sql, params)
  return result[0].count > 0
}

/**
 * Check if option value exists for attribute
 */
export const optionValueExists = async (
  attributeId: number,
  optionValue: string,
  excludeId?: number
): Promise<boolean> => {
  let sql = 'SELECT COUNT(*) as count FROM attribute_options WHERE attribute_id = ? AND option_value = ?'
  const params: any[] = [attributeId, optionValue]

  if (excludeId) {
    sql += ' AND id != ?'
    params.push(excludeId)
  }

  const result = await query<Array<{ count: number }>>(sql, params)
  return result[0].count > 0
}
