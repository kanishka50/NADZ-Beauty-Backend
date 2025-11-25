import { query } from '../config/database'
import { OkPacket } from '../types'

export interface Brand {
  id: number
  name: string
  slug: string
  description: string | null
  logo: string | null
  is_active: boolean
  display_order: number
  created_at: Date
  updated_at: Date
}

/**
 * Get all brands
 */
export const getAllBrands = async (): Promise<Brand[]> => {
  const sql = `
    SELECT * FROM brands
    ORDER BY display_order ASC, name ASC
  `
  return await query<Brand[]>(sql)
}

/**
 * Get active brands only
 */
export const getActiveBrands = async (): Promise<Brand[]> => {
  const sql = `
    SELECT * FROM brands
    WHERE is_active = TRUE
    ORDER BY display_order ASC, name ASC
  `
  return await query<Brand[]>(sql)
}

/**
 * Get brand by ID
 */
export const getBrandById = async (id: number): Promise<Brand | null> => {
  const sql = 'SELECT * FROM brands WHERE id = ?'
  const brands = await query<Brand[]>(sql, [id])
  return brands.length > 0 ? brands[0] : null
}

/**
 * Get brand by slug
 */
export const getBrandBySlug = async (slug: string): Promise<Brand | null> => {
  const sql = 'SELECT * FROM brands WHERE slug = ?'
  const brands = await query<Brand[]>(sql, [slug])
  return brands.length > 0 ? brands[0] : null
}

/**
 * Create new brand
 */
export const createBrand = async (data: {
  name: string
  slug: string
  description?: string
  logo?: string
  is_active?: boolean
  display_order?: number
}): Promise<number> => {
  const sql = `
    INSERT INTO brands (name, slug, description, logo, is_active, display_order)
    VALUES (?, ?, ?, ?, ?, ?)
  `
  const result = await query<OkPacket>(sql, [
    data.name,
    data.slug,
    data.description || null,
    data.logo || null,
    data.is_active !== undefined ? data.is_active : true,
    data.display_order || 0,
  ])
  return result.insertId
}

/**
 * Update brand
 */
export const updateBrand = async (
  id: number,
  data: {
    name?: string
    slug?: string
    description?: string
    logo?: string
    is_active?: boolean
    display_order?: number
  }
): Promise<void> => {
  const fields: string[] = []
  const values: any[] = []

  if (data.name !== undefined) {
    fields.push('name = ?')
    values.push(data.name)
  }
  if (data.slug !== undefined) {
    fields.push('slug = ?')
    values.push(data.slug)
  }
  if (data.description !== undefined) {
    fields.push('description = ?')
    values.push(data.description)
  }
  if (data.logo !== undefined) {
    fields.push('logo = ?')
    values.push(data.logo)
  }
  if (data.is_active !== undefined) {
    fields.push('is_active = ?')
    values.push(data.is_active)
  }
  if (data.display_order !== undefined) {
    fields.push('display_order = ?')
    values.push(data.display_order)
  }

  if (fields.length === 0) return

  values.push(id)
  const sql = `UPDATE brands SET ${fields.join(', ')}, updated_at = NOW() WHERE id = ?`
  await query(sql, values)
}

/**
 * Soft delete brand
 */
export const deleteBrand = async (id: number): Promise<void> => {
  const sql = 'UPDATE brands SET is_active = FALSE WHERE id = ?'
  await query(sql, [id])
}

/**
 * Check if brand slug exists
 */
export const brandSlugExists = async (slug: string, excludeId?: number): Promise<boolean> => {
  let sql = 'SELECT COUNT(*) as count FROM brands WHERE slug = ?'
  const params: any[] = [slug]

  if (excludeId) {
    sql += ' AND id != ?'
    params.push(excludeId)
  }

  const result = await query<Array<{ count: number }>>(sql, params)
  return result[0].count > 0
}
