import { Request, Response } from 'express'
import { query, rawQuery } from '../../config/database'
import { getActiveCategories, getCategoryBySlug, getCategoryById } from '../../models/categoryModel'

interface CategoryWithProductCount {
  id: number
  name: string
  slug: string
  description: string | null
  parent_id: number | null
  parent_name: string | null
  is_active: boolean
  display_order: number
  product_count: number
  subcategories?: CategoryWithProductCount[]
}

/**
 * Get all active categories
 * GET /api/categories
 */
export const getCategories = async (_req: Request, res: Response): Promise<void> => {
  try {
    const sql = `
      SELECT
        c.*,
        p.name as parent_name,
        COUNT(DISTINCT pr.id) as product_count
      FROM categories c
      LEFT JOIN categories p ON c.parent_id = p.id
      LEFT JOIN products pr ON pr.category_id = c.id AND pr.is_active = TRUE
      WHERE c.is_active = TRUE
      GROUP BY c.id
      ORDER BY c.display_order ASC, c.name ASC
    `

    const categories = await query<CategoryWithProductCount[]>(sql)

    // Build hierarchical structure
    const parentCategories = categories.filter(c => !c.parent_id)
    const categoriesWithChildren = parentCategories.map(parent => ({
      ...parent,
      subcategories: categories.filter(c => c.parent_id === parent.id)
    }))

    res.status(200).json({
      success: true,
      data: {
        categories: categoriesWithChildren,
        all: categories // Flat list for filters
      }
    })
  } catch (error) {
    console.error('Error fetching categories:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to fetch categories'
    })
  }
}

/**
 * Get single category with products
 * GET /api/categories/:identifier
 */
export const getCategory = async (req: Request, res: Response): Promise<void> => {
  try {
    const { identifier } = req.params
    const { page = '1', limit = '12', sortBy = 'newest' } = req.query

    // Get category by ID or slug
    let category
    const id = parseInt(identifier)
    if (!isNaN(id)) {
      category = await getCategoryById(id)
    } else {
      category = await getCategoryBySlug(identifier)
    }

    if (!category || !category.is_active) {
      res.status(404).json({
        success: false,
        error: 'Category not found'
      })
      return
    }

    const pagination = {
      page: Math.max(1, parseInt(page as string) || 1),
      limit: Math.min(100, Math.max(1, parseInt(limit as string) || 12))
    }
    const offset = (pagination.page - 1) * pagination.limit

    // Build ORDER BY clause
    let orderBy = 'p.created_at DESC'
    switch (sortBy) {
      case 'price_asc':
        orderBy = 'min_price ASC'
        break
      case 'price_desc':
        orderBy = 'min_price DESC'
        break
      case 'newest':
        orderBy = 'p.created_at DESC'
        break
      case 'popular':
        orderBy = 'p.total_sales DESC'
        break
      case 'name_asc':
        orderBy = 'p.name ASC'
        break
    }

    // Get products in this category (including subcategories)
    const countSql = `
      SELECT COUNT(DISTINCT p.id) as total
      FROM products p
      WHERE p.is_active = TRUE
        AND (p.category_id = ? OR p.subcategory_id = ?)
    `
    const countResult = await query<{ total: number }[]>(countSql, [category.id, category.id])
    const total = countResult[0]?.total || 0

    const productsSql = `
      SELECT
        p.*,
        b.name as brand_name,
        b.slug as brand_slug,
        c.name as category_name,
        c.slug as category_slug,
        MIN(CASE WHEN pv.is_active = TRUE THEN pv.price ELSE NULL END) as min_price,
        MAX(CASE WHEN pv.is_active = TRUE THEN pv.price ELSE NULL END) as max_price,
        COALESCE(SUM(CASE WHEN pv.is_active = TRUE THEN pv.stock_quantity ELSE 0 END), 0) as total_stock
      FROM products p
      LEFT JOIN brands b ON p.brand_id = b.id
      LEFT JOIN categories c ON p.category_id = c.id
      LEFT JOIN product_variants pv ON p.id = pv.product_id
      WHERE p.is_active = TRUE
        AND (p.category_id = ? OR p.subcategory_id = ?)
      GROUP BY p.id
      ORDER BY ${orderBy}
      LIMIT ? OFFSET ?
    `

    const products = await rawQuery<any[]>(productsSql, [category.id, category.id, pagination.limit, offset])

    // Get subcategories if this is a parent category
    const subcategoriesSql = `
      SELECT
        c.*,
        COUNT(DISTINCT p.id) as product_count
      FROM categories c
      LEFT JOIN products p ON (p.category_id = c.id OR p.subcategory_id = c.id) AND p.is_active = TRUE
      WHERE c.parent_id = ? AND c.is_active = TRUE
      GROUP BY c.id
      ORDER BY c.display_order ASC, c.name ASC
    `
    const subcategories = await query<CategoryWithProductCount[]>(subcategoriesSql, [category.id])

    // Get parent category if this is a subcategory
    let parentCategory = null
    if (category.parent_id) {
      parentCategory = await getCategoryById(category.parent_id)
    }

    const totalPages = Math.ceil(total / pagination.limit)

    res.status(200).json({
      success: true,
      data: {
        category: {
          ...category,
          parent: parentCategory,
          subcategories
        },
        products,
        pagination: {
          page: pagination.page,
          limit: pagination.limit,
          total,
          totalPages,
          hasNextPage: pagination.page < totalPages,
          hasPrevPage: pagination.page > 1
        }
      }
    })
  } catch (error) {
    console.error('Error fetching category:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to fetch category'
    })
  }
}

/**
 * Get categories for navigation menu
 * GET /api/categories/menu
 */
export const getCategoriesMenu = async (_req: Request, res: Response): Promise<void> => {
  try {
    const categories = await getActiveCategories()

    // Build hierarchical menu structure
    const parentCategories = categories.filter(c => !c.parent_id)
    const menu = parentCategories.map(parent => ({
      id: parent.id,
      name: parent.name,
      slug: parent.slug,
      subcategories: categories
        .filter(c => c.parent_id === parent.id)
        .map(sub => ({
          id: sub.id,
          name: sub.name,
          slug: sub.slug
        }))
    }))

    res.status(200).json({
      success: true,
      data: { menu }
    })
  } catch (error) {
    console.error('Error fetching categories menu:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to fetch categories menu'
    })
  }
}
