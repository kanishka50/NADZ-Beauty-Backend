import { Request, Response } from 'express'
import { query, rawQuery } from '../../config/database'
import { getBrandBySlug, getBrandById } from '../../models/brandModel'

interface BrandWithProductCount {
  id: number
  name: string
  slug: string
  description: string | null
  logo: string | null
  is_active: boolean
  display_order: number
  product_count: number
}

/**
 * Get all active brands
 * GET /api/brands
 */
export const getBrands = async (_req: Request, res: Response): Promise<void> => {
  try {
    const sql = `
      SELECT
        b.*,
        COUNT(DISTINCT p.id) as product_count
      FROM brands b
      LEFT JOIN products p ON p.brand_id = b.id AND p.is_active = TRUE
      WHERE b.is_active = TRUE
      GROUP BY b.id
      ORDER BY b.display_order ASC, b.name ASC
    `

    const brands = await query<BrandWithProductCount[]>(sql)

    res.status(200).json({
      success: true,
      data: { brands }
    })
  } catch (error) {
    console.error('Error fetching brands:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to fetch brands'
    })
  }
}

/**
 * Get single brand with products
 * GET /api/brands/:identifier
 */
export const getBrand = async (req: Request, res: Response): Promise<void> => {
  try {
    const { identifier } = req.params
    const { page = '1', limit = '12', sortBy = 'newest', category } = req.query

    // Get brand by ID or slug
    let brand
    const id = parseInt(identifier)
    if (!isNaN(id)) {
      brand = await getBrandById(id)
    } else {
      brand = await getBrandBySlug(identifier)
    }

    if (!brand || !brand.is_active) {
      res.status(404).json({
        success: false,
        error: 'Brand not found'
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

    // Build WHERE clause
    const conditions = ['p.is_active = TRUE', 'p.brand_id = ?']
    const params: any[] = [brand.id]

    if (category) {
      conditions.push('(c.slug = ? OR c.id = ?)')
      params.push(category, category)
    }

    const whereClause = conditions.join(' AND ')

    // Get total count
    const countSql = `
      SELECT COUNT(DISTINCT p.id) as total
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      WHERE ${whereClause}
    `
    const countResult = await query<{ total: number }[]>(countSql, params)
    const total = countResult[0]?.total || 0

    // Get products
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
      WHERE ${whereClause}
      GROUP BY p.id
      ORDER BY ${orderBy}
      LIMIT ? OFFSET ?
    `

    const products = await rawQuery<any[]>(productsSql, [...params, pagination.limit, offset])

    // Get categories that have products from this brand
    const categoriesSql = `
      SELECT
        c.id,
        c.name,
        c.slug,
        COUNT(DISTINCT p.id) as product_count
      FROM categories c
      INNER JOIN products p ON p.category_id = c.id AND p.brand_id = ? AND p.is_active = TRUE
      WHERE c.is_active = TRUE
      GROUP BY c.id
      ORDER BY c.display_order ASC, c.name ASC
    `
    const categories = await query<any[]>(categoriesSql, [brand.id])

    const totalPages = Math.ceil(total / pagination.limit)

    res.status(200).json({
      success: true,
      data: {
        brand: {
          ...brand,
          categories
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
    console.error('Error fetching brand:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to fetch brand'
    })
  }
}

/**
 * Get featured brands
 * GET /api/brands/featured
 */
export const getFeaturedBrands = async (_req: Request, res: Response): Promise<void> => {
  try {
    const sql = `
      SELECT
        b.*,
        COUNT(DISTINCT p.id) as product_count
      FROM brands b
      LEFT JOIN products p ON p.brand_id = b.id AND p.is_active = TRUE
      WHERE b.is_active = TRUE
      GROUP BY b.id
      HAVING product_count > 0
      ORDER BY product_count DESC, b.display_order ASC
      LIMIT 6
    `

    const brands = await rawQuery<BrandWithProductCount[]>(sql)

    res.status(200).json({
      success: true,
      data: { brands }
    })
  } catch (error) {
    console.error('Error fetching featured brands:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to fetch featured brands'
    })
  }
}
