import { query } from '../config/database'
import { OkPacket } from '../types'

export interface ProductVariant {
  id: number
  product_id: number
  sku: string
  price: number
  compare_at_price: number | null
  cost_price: number | null
  stock_quantity: number
  low_stock_threshold: number
  weight: number | null
  barcode: string | null
  is_active: boolean
  position: number
  created_at: Date
  updated_at: Date
}

export interface VariantAttributeValue {
  id: number
  variant_id: number
  attribute_id: number
  option_id: number
  attribute_name?: string
  option_value?: string
}

export interface ProductVariantWithAttributes extends ProductVariant {
  attributes: {
    [key: string]: string // e.g., { "Size": "300ml", "Color": "Green" }
  }
}

/**
 * Get all variants for a specific product with their attributes
 */
export const getVariantsByProductId = async (
  productId: number
): Promise<ProductVariantWithAttributes[]> => {
  const sql = `
    SELECT
      v.*,
      GROUP_CONCAT(
        CONCAT(pa.attribute_name, ':', ao.option_value)
        ORDER BY pa.display_order
        SEPARATOR '|'
      ) AS attribute_string
    FROM product_variants v
    LEFT JOIN variant_attribute_values vav ON v.id = vav.variant_id
    LEFT JOIN product_attributes pa ON vav.attribute_id = pa.id
    LEFT JOIN attribute_options ao ON vav.option_id = ao.id
    WHERE v.product_id = ?
    GROUP BY v.id
    ORDER BY v.position, v.created_at
  `
  const rows = await query<any[]>(sql, [productId])

  // Parse attribute_string into object
  return rows.map((row) => {
    const { attribute_string, ...variant } = row
    const attributes: { [key: string]: string } = {}

    if (attribute_string) {
      attribute_string.split('|').forEach((attr: string) => {
        const [name, value] = attr.split(':')
        if (name && value) {
          attributes[name] = value
        }
      })
    }

    return { ...variant, attributes }
  })
}

/**
 * Get variant by ID with attributes
 */
export const getVariantById = async (id: number): Promise<ProductVariantWithAttributes | null> => {
  const sql = `
    SELECT
      v.*,
      GROUP_CONCAT(
        CONCAT(pa.attribute_name, ':', ao.option_value)
        ORDER BY pa.display_order
        SEPARATOR '|'
      ) AS attribute_string
    FROM product_variants v
    LEFT JOIN variant_attribute_values vav ON v.id = vav.variant_id
    LEFT JOIN product_attributes pa ON vav.attribute_id = pa.id
    LEFT JOIN attribute_options ao ON vav.option_id = ao.id
    WHERE v.id = ?
    GROUP BY v.id
  `
  const rows = await query<any[]>(sql, [id])

  if (rows.length === 0) return null

  const { attribute_string, ...variant } = rows[0]
  const attributes: { [key: string]: string } = {}

  if (attribute_string) {
    attribute_string.split('|').forEach((attr: string) => {
      const [name, value] = attr.split(':')
      if (name && value) {
        attributes[name] = value
      }
    })
  }

  return { ...variant, attributes }
}

/**
 * Create new variant with attributes
 */
export const createVariant = async (data: {
  product_id: number
  sku: string
  price: number
  compare_at_price?: number
  cost_price?: number
  stock_quantity?: number
  low_stock_threshold?: number
  weight?: number
  barcode?: string
  is_active?: boolean
  position?: number
  attributes?: { attribute_id: number; option_id: number }[] // Array of attribute-option pairs
}): Promise<number> => {
  // Insert variant
  const sql = `
    INSERT INTO product_variants (
      product_id, sku, price, compare_at_price, cost_price,
      stock_quantity, low_stock_threshold, weight, barcode,
      is_active, position
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `
  const result = await query<OkPacket>(sql, [
    data.product_id,
    data.sku,
    data.price,
    data.compare_at_price || null,
    data.cost_price || null,
    data.stock_quantity || 0,
    data.low_stock_threshold || 10,
    data.weight || null,
    data.barcode || null,
    data.is_active !== undefined ? data.is_active : true,
    data.position || 0,
  ])

  const variantId = result.insertId

  // Insert attribute values if provided
  if (data.attributes && data.attributes.length > 0) {
    for (const attr of data.attributes) {
      await addVariantAttributeValue(variantId, attr.attribute_id, attr.option_id)
    }
  }

  return variantId
}

/**
 * Update variant
 */
export const updateVariant = async (
  id: number,
  data: {
    sku?: string
    price?: number
    compare_at_price?: number | null
    cost_price?: number | null
    stock_quantity?: number
    low_stock_threshold?: number
    weight?: number | null
    barcode?: string | null
    is_active?: boolean
    position?: number
  }
): Promise<void> => {
  const fields: string[] = []
  const values: any[] = []

  if (data.sku !== undefined) {
    fields.push('sku = ?')
    values.push(data.sku)
  }
  if (data.price !== undefined) {
    fields.push('price = ?')
    values.push(data.price)
  }
  if (data.compare_at_price !== undefined) {
    fields.push('compare_at_price = ?')
    values.push(data.compare_at_price)
  }
  if (data.cost_price !== undefined) {
    fields.push('cost_price = ?')
    values.push(data.cost_price)
  }
  if (data.stock_quantity !== undefined) {
    fields.push('stock_quantity = ?')
    values.push(data.stock_quantity)
  }
  if (data.low_stock_threshold !== undefined) {
    fields.push('low_stock_threshold = ?')
    values.push(data.low_stock_threshold)
  }
  if (data.weight !== undefined) {
    fields.push('weight = ?')
    values.push(data.weight)
  }
  if (data.barcode !== undefined) {
    fields.push('barcode = ?')
    values.push(data.barcode)
  }
  if (data.is_active !== undefined) {
    fields.push('is_active = ?')
    values.push(data.is_active)
  }
  if (data.position !== undefined) {
    fields.push('position = ?')
    values.push(data.position)
  }

  if (fields.length === 0) return

  values.push(id)
  const sql = `UPDATE product_variants SET ${fields.join(', ')}, updated_at = NOW() WHERE id = ?`
  await query(sql, values)
}

/**
 * Delete variant (soft delete)
 */
export const deleteVariant = async (id: number): Promise<void> => {
  const sql = 'UPDATE product_variants SET is_active = FALSE WHERE id = ?'
  await query(sql, [id])
}

/**
 * Hard delete variant
 */
export const hardDeleteVariant = async (id: number): Promise<void> => {
  const sql = 'DELETE FROM product_variants WHERE id = ?'
  await query(sql, [id])
}

/**
 * Add attribute value to variant
 */
export const addVariantAttributeValue = async (
  variantId: number,
  attributeId: number,
  optionId: number
): Promise<number> => {
  const sql = `
    INSERT INTO variant_attribute_values (variant_id, attribute_id, option_id)
    VALUES (?, ?, ?)
  `
  const result = await query<OkPacket>(sql, [variantId, attributeId, optionId])
  return result.insertId
}

/**
 * Remove attribute value from variant
 */
export const removeVariantAttributeValue = async (
  variantId: number,
  attributeId: number
): Promise<void> => {
  const sql = 'DELETE FROM variant_attribute_values WHERE variant_id = ? AND attribute_id = ?'
  await query(sql, [variantId, attributeId])
}

/**
 * Update variant attribute value
 */
export const updateVariantAttributeValue = async (
  variantId: number,
  attributeId: number,
  optionId: number
): Promise<void> => {
  const sql = `
    UPDATE variant_attribute_values
    SET option_id = ?
    WHERE variant_id = ? AND attribute_id = ?
  `
  await query(sql, [optionId, variantId, attributeId])
}

/**
 * Get all attribute values for a variant
 */
export const getVariantAttributeValues = async (
  variantId: number
): Promise<VariantAttributeValue[]> => {
  const sql = `
    SELECT
      vav.*,
      pa.attribute_name,
      ao.option_value
    FROM variant_attribute_values vav
    JOIN product_attributes pa ON vav.attribute_id = pa.id
    JOIN attribute_options ao ON vav.option_id = ao.id
    WHERE vav.variant_id = ?
    ORDER BY pa.display_order
  `
  return await query<VariantAttributeValue[]>(sql, [variantId])
}

/**
 * Check if variant with same attributes exists
 */
export const variantWithAttributesExists = async (
  productId: number,
  attributeOptionPairs: { attribute_id: number; option_id: number }[],
  excludeVariantId?: number
): Promise<boolean> => {
  // Get all variants for this product
  const variants = await getVariantsByProductId(productId)

  for (const variant of variants) {
    if (excludeVariantId && variant.id === excludeVariantId) continue

    // Get attribute values for this variant
    const variantAttrs = await getVariantAttributeValues(variant.id)

    // Check if this variant has the same attribute-option pairs
    if (variantAttrs.length === attributeOptionPairs.length) {
      const matches = attributeOptionPairs.every((pair) =>
        variantAttrs.some(
          (attr) => attr.attribute_id === pair.attribute_id && attr.option_id === pair.option_id
        )
      )

      if (matches) return true
    }
  }

  return false
}

/**
 * Check if SKU exists
 */
export const skuExists = async (sku: string, excludeId?: number): Promise<boolean> => {
  let sql = 'SELECT COUNT(*) as count FROM product_variants WHERE sku = ?'
  const params: any[] = [sku]

  if (excludeId) {
    sql += ' AND id != ?'
    params.push(excludeId)
  }

  const result = await query<Array<{ count: number }>>(sql, params)
  return result[0].count > 0
}

/**
 * Get total stock for product (sum of all active variant stock)
 */
export const getTotalVariantStock = async (productId: number): Promise<number> => {
  const sql = `
    SELECT COALESCE(SUM(stock_quantity), 0) as total_stock
    FROM product_variants
    WHERE product_id = ? AND is_active = TRUE
  `
  const result = await query<Array<{ total_stock: number }>>(sql, [productId])
  return result[0].total_stock
}

/**
 * Generate variant combinations from attributes
 * This creates all possible combinations of attribute options
 */
export const generateVariantCombinations = async (
  _productId: number,
  attributeOptions: { attribute_id: number; option_ids: number[] }[]
): Promise<{ attribute_id: number; option_id: number }[][]> => {
  if (attributeOptions.length === 0) return []

  // Helper function to generate cartesian product
  const cartesianProduct = (arrays: number[][]): number[][] => {
    return arrays.reduce(
      (acc, curr) => {
        return acc.flatMap((a) => curr.map((b) => [...a, b]))
      },
      [[]] as number[][]
    )
  }

  // Extract option IDs for each attribute
  const optionArrays = attributeOptions.map((attr) => attr.option_ids)

  // Generate all combinations
  const combinations = cartesianProduct(optionArrays)

  // Map back to attribute-option pairs
  return combinations.map((combination) =>
    combination.map((optionId, index) => ({
      attribute_id: attributeOptions[index].attribute_id,
      option_id: optionId,
    }))
  )
}
