import { query } from '../config/database'
import { OkPacket } from '../types'

export interface Product {
  id: number
  brand_id: number
  category_id: number
  subcategory_id: number | null
  name: string
  slug: string
  sku: string
  description: string | null
  key_ingredients: string | null
  usage_instructions: string | null
  is_active: boolean
  is_featured: boolean
  is_new_arrival: boolean
  new_arrival_until: Date | null
  has_variants: boolean
  meta_title: string | null
  meta_description: string | null
  total_sales: number
  view_count: number
  created_at: Date
  updated_at: Date
}

export interface ProductWithDetails extends Product {
  brand_name: string
  category_name: string
  variant_count?: number
  total_stock?: number  // Calculated from variants
  min_price?: number    // Lowest variant price
  max_price?: number    // Highest variant price
}

/**
 * Get all products with brand and category details
 */
export const getAllProducts = async (): Promise<ProductWithDetails[]> => {
  const sql = `
    SELECT
      p.*,
      b.name as brand_name,
      c.name as category_name,
      COUNT(DISTINCT pv.id) as variant_count,
      SUM(CASE WHEN pv.is_active = TRUE THEN pv.stock_quantity ELSE 0 END) as total_stock,
      MIN(CASE WHEN pv.is_active = TRUE THEN pv.price ELSE NULL END) as min_price,
      MAX(CASE WHEN pv.is_active = TRUE THEN pv.price ELSE NULL END) as max_price
    FROM products p
    LEFT JOIN brands b ON p.brand_id = b.id
    LEFT JOIN categories c ON p.category_id = c.id
    LEFT JOIN product_variants pv ON p.id = pv.product_id
    GROUP BY p.id
    ORDER BY p.created_at DESC
  `
  return await query<ProductWithDetails[]>(sql)
}

/**
 * Get active products only
 */
export const getActiveProducts = async (): Promise<ProductWithDetails[]> => {
  const sql = `
    SELECT
      p.*,
      b.name as brand_name,
      c.name as category_name,
      COUNT(DISTINCT pv.id) as variant_count,
      SUM(CASE WHEN pv.is_active = TRUE THEN pv.stock_quantity ELSE 0 END) as total_stock,
      MIN(CASE WHEN pv.is_active = TRUE THEN pv.price ELSE NULL END) as min_price,
      MAX(CASE WHEN pv.is_active = TRUE THEN pv.price ELSE NULL END) as max_price
    FROM products p
    LEFT JOIN brands b ON p.brand_id = b.id
    LEFT JOIN categories c ON p.category_id = c.id
    LEFT JOIN product_variants pv ON p.id = pv.product_id
    WHERE p.is_active = TRUE
    GROUP BY p.id
    ORDER BY p.created_at DESC
  `
  return await query<ProductWithDetails[]>(sql)
}

/**
 * Get product by ID
 */
export const getProductById = async (id: number): Promise<ProductWithDetails | null> => {
  const sql = `
    SELECT
      p.*,
      b.name as brand_name,
      c.name as category_name,
      COUNT(DISTINCT pv.id) as variant_count,
      SUM(CASE WHEN pv.is_active = TRUE THEN pv.stock_quantity ELSE 0 END) as total_stock,
      MIN(CASE WHEN pv.is_active = TRUE THEN pv.price ELSE NULL END) as min_price,
      MAX(CASE WHEN pv.is_active = TRUE THEN pv.price ELSE NULL END) as max_price
    FROM products p
    LEFT JOIN brands b ON p.brand_id = b.id
    LEFT JOIN categories c ON p.category_id = c.id
    LEFT JOIN product_variants pv ON p.id = pv.product_id
    WHERE p.id = ?
    GROUP BY p.id
  `
  const products = await query<ProductWithDetails[]>(sql, [id])
  return products.length > 0 ? products[0] : null
}

/**
 * Get product by slug
 */
export const getProductBySlug = async (slug: string): Promise<ProductWithDetails | null> => {
  const sql = `
    SELECT
      p.*,
      b.name as brand_name,
      c.name as category_name,
      COUNT(DISTINCT pv.id) as variant_count,
      SUM(CASE WHEN pv.is_active = TRUE THEN pv.stock_quantity ELSE 0 END) as total_stock,
      MIN(CASE WHEN pv.is_active = TRUE THEN pv.price ELSE NULL END) as min_price,
      MAX(CASE WHEN pv.is_active = TRUE THEN pv.price ELSE NULL END) as max_price
    FROM products p
    LEFT JOIN brands b ON p.brand_id = b.id
    LEFT JOIN categories c ON p.category_id = c.id
    LEFT JOIN product_variants pv ON p.id = pv.product_id
    WHERE p.slug = ?
    GROUP BY p.id
  `
  const products = await query<ProductWithDetails[]>(sql, [slug])
  return products.length > 0 ? products[0] : null
}

/**
 * Create new product
 */
export const createProduct = async (data: {
  brand_id: number
  category_id: number
  subcategory_id?: number
  name: string
  slug: string
  sku: string
  description?: string
  key_ingredients?: string
  usage_instructions?: string
  is_active?: boolean
  is_featured?: boolean
  is_new_arrival?: boolean
  new_arrival_until?: Date
  meta_title?: string
  meta_description?: string
}): Promise<number> => {
  const sql = `
    INSERT INTO products (
      brand_id, category_id, subcategory_id, name, slug, sku, description,
      key_ingredients, usage_instructions, is_active, is_featured, is_new_arrival,
      new_arrival_until, meta_title, meta_description
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `
  const result = await query<OkPacket>(sql, [
    data.brand_id,
    data.category_id,
    data.subcategory_id || null,
    data.name,
    data.slug,
    data.sku,
    data.description || null,
    data.key_ingredients || null,
    data.usage_instructions || null,
    data.is_active !== undefined ? data.is_active : true,
    data.is_featured !== undefined ? data.is_featured : false,
    data.is_new_arrival !== undefined ? data.is_new_arrival : false,
    data.new_arrival_until || null,
    data.meta_title || null,
    data.meta_description || null,
  ])
  return result.insertId
}

/**
 * Update product
 */
export const updateProduct = async (
  id: number,
  data: {
    brand_id?: number
    category_id?: number
    subcategory_id?: number
    name?: string
    slug?: string
    sku?: string
    description?: string
    key_ingredients?: string
    usage_instructions?: string
    is_active?: boolean
    is_featured?: boolean
    is_new_arrival?: boolean
    new_arrival_until?: Date
    meta_title?: string
    meta_description?: string
  }
): Promise<void> => {
  const fields: string[] = []
  const values: any[] = []

  if (data.brand_id !== undefined) {
    fields.push('brand_id = ?')
    values.push(data.brand_id)
  }
  if (data.category_id !== undefined) {
    fields.push('category_id = ?')
    values.push(data.category_id)
  }
  if (data.subcategory_id !== undefined) {
    fields.push('subcategory_id = ?')
    values.push(data.subcategory_id || null)
  }
  if (data.name !== undefined) {
    fields.push('name = ?')
    values.push(data.name)
  }
  if (data.slug !== undefined) {
    fields.push('slug = ?')
    values.push(data.slug)
  }
  if (data.sku !== undefined) {
    fields.push('sku = ?')
    values.push(data.sku)
  }
  if (data.description !== undefined) {
    fields.push('description = ?')
    values.push(data.description ? data.description : null)
  }
  if (data.key_ingredients !== undefined) {
    fields.push('key_ingredients = ?')
    values.push(data.key_ingredients ? data.key_ingredients : null)
  }
  if (data.usage_instructions !== undefined) {
    fields.push('usage_instructions = ?')
    values.push(data.usage_instructions ? data.usage_instructions : null)
  }
  if (data.is_active !== undefined) {
    fields.push('is_active = ?')
    values.push(data.is_active)
  }
  if (data.is_featured !== undefined) {
    fields.push('is_featured = ?')
    values.push(data.is_featured)
  }
  if (data.is_new_arrival !== undefined) {
    fields.push('is_new_arrival = ?')
    values.push(data.is_new_arrival)
  }
  if (data.new_arrival_until !== undefined) {
    fields.push('new_arrival_until = ?')
    values.push(data.new_arrival_until || null)
  }
  if (data.meta_title !== undefined) {
    fields.push('meta_title = ?')
    values.push(data.meta_title || null)
  }
  if (data.meta_description !== undefined) {
    fields.push('meta_description = ?')
    values.push(data.meta_description || null)
  }

  if (fields.length === 0) return

  values.push(id)
  const sql = `UPDATE products SET ${fields.join(', ')}, updated_at = NOW() WHERE id = ?`
  await query(sql, values)
}

/**
 * Soft delete product
 */
export const deleteProduct = async (id: number): Promise<void> => {
  const sql = 'UPDATE products SET is_active = FALSE WHERE id = ?'
  await query(sql, [id])
}

/**
 * Check if product slug exists
 */
export const productSlugExists = async (slug: string, excludeId?: number): Promise<boolean> => {
  let sql = 'SELECT COUNT(*) as count FROM products WHERE slug = ?'
  const params: any[] = [slug]

  if (excludeId) {
    sql += ' AND id != ?'
    params.push(excludeId)
  }

  const result = await query<Array<{ count: number }>>(sql, params)
  return result[0].count > 0
}

