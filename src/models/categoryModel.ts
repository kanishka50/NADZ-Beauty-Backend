import { query } from '../config/database'
import { OkPacket } from '../types'

export interface Category {
  id: number
  name: string
  slug: string
  description: string | null
  parent_id: number | null
  is_active: boolean
  display_order: number
  created_at: Date
  updated_at: Date
}

export interface CategoryWithParent extends Category {
  parent_name: string | null
}

/**
 * Get all categories
 */
export const getAllCategories = async (): Promise<CategoryWithParent[]> => {
  const sql = `
    SELECT
      c.*,
      p.name as parent_name
    FROM categories c
    LEFT JOIN categories p ON c.parent_id = p.id
    ORDER BY c.display_order ASC, c.name ASC
  `
  return await query<CategoryWithParent[]>(sql)
}

/**
 * Get active categories only
 */
export const getActiveCategories = async (): Promise<CategoryWithParent[]> => {
  const sql = `
    SELECT
      c.*,
      p.name as parent_name
    FROM categories c
    LEFT JOIN categories p ON c.parent_id = p.id
    WHERE c.is_active = TRUE
    ORDER BY c.display_order ASC, c.name ASC
  `
  return await query<CategoryWithParent[]>(sql)
}

/**
 * Get category by ID
 */
export const getCategoryById = async (id: number): Promise<Category | null> => {
  const sql = 'SELECT * FROM categories WHERE id = ?'
  const categories = await query<Category[]>(sql, [id])
  return categories.length > 0 ? categories[0] : null
}

/**
 * Get category by slug
 */
export const getCategoryBySlug = async (slug: string): Promise<Category | null> => {
  const sql = 'SELECT * FROM categories WHERE slug = ?'
  const categories = await query<Category[]>(sql, [slug])
  return categories.length > 0 ? categories[0] : null
}

/**
 * Create new category
 */
export const createCategory = async (data: {
  name: string
  slug: string
  description?: string
  parent_id?: number
  is_active?: boolean
  display_order?: number
}): Promise<number> => {
  const sql = `
    INSERT INTO categories (name, slug, description, parent_id, is_active, display_order)
    VALUES (?, ?, ?, ?, ?, ?)
  `
  const result = await query<OkPacket>(sql, [
    data.name,
    data.slug,
    data.description || null,
    data.parent_id || null,
    data.is_active !== undefined ? data.is_active : true,
    data.display_order || 0,
  ])
  return result.insertId
}

/**
 * Update category
 */
export const updateCategory = async (
  id: number,
  data: {
    name?: string
    slug?: string
    description?: string
    parent_id?: number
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
  if (data.parent_id !== undefined) {
    fields.push('parent_id = ?')
    values.push(data.parent_id)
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
  const sql = `UPDATE categories SET ${fields.join(', ')}, updated_at = NOW() WHERE id = ?`
  await query(sql, values)
}

/**
 * Soft delete category
 */
export const deleteCategory = async (id: number): Promise<void> => {
  const sql = 'UPDATE categories SET is_active = FALSE WHERE id = ?'
  await query(sql, [id])
}

/**
 * Get parent categories (categories with no parent)
 */
export const getParentCategories = async (): Promise<Category[]> => {
  const sql = `
    SELECT * FROM categories
    WHERE parent_id IS NULL
    ORDER BY display_order ASC, name ASC
  `
  return await query<Category[]>(sql)
}

/**
 * Get subcategories of a parent
 */
export const getSubcategories = async (parentId: number): Promise<Category[]> => {
  const sql = `
    SELECT * FROM categories
    WHERE parent_id = ?
    ORDER BY display_order ASC, name ASC
  `
  return await query<Category[]>(sql, [parentId])
}

/**
 * Check if category slug exists
 */
export const categorySlugExists = async (slug: string, excludeId?: number): Promise<boolean> => {
  let sql = 'SELECT COUNT(*) as count FROM categories WHERE slug = ?'
  const params: any[] = [slug]

  if (excludeId) {
    sql += ' AND id != ?'
    params.push(excludeId)
  }

  const result = await query<Array<{ count: number }>>(sql, params)
  return result[0].count > 0
}
