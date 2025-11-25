import { Request, Response } from 'express'
import { query, rawQuery } from '../../config/database'
import { ProductWithDetails, getProductBySlug, getProductById } from '../../models/productModel'
import { getVariantsByProductId, ProductVariantWithAttributes } from '../../models/productVariantModel'
import { getProductImages, getPrimaryImagesForProducts } from '../../models/productImageModel'

interface ProductFilters {
  category?: string
  brand?: string
  minPrice?: number
  maxPrice?: number
  search?: string
  featured?: boolean
  newArrivals?: boolean
  inStock?: boolean
  sortBy?: 'price_asc' | 'price_desc' | 'newest' | 'oldest' | 'popular' | 'name_asc' | 'name_desc'
}

interface PaginationParams {
  page: number
  limit: number
}

interface ProductImage {
  id: number
  url: string
  alt_text: string | null
  is_primary: boolean
  position: number
}

interface PublicProduct extends ProductWithDetails {
  images?: ProductImage[]
  primary_image?: string | null
}

interface PublicProductDetail extends PublicProduct {
  variants: ProductVariantWithAttributes[]
  related_products?: PublicProduct[]
  brand?: any
  category?: any
}

/**
 * Get paginated products with filters
 * GET /api/products
 */
export const getProducts = async (req: Request, res: Response): Promise<void> => {
  try {
    const {
      category,
      brand,
      minPrice,
      maxPrice,
      search,
      featured,
      newArrivals,
      inStock,
      sortBy = 'newest',
      page = '1',
      limit = '12'
    } = req.query

    const filters: ProductFilters = {
      category: category as string,
      brand: brand as string,
      minPrice: minPrice ? parseFloat(minPrice as string) : undefined,
      maxPrice: maxPrice ? parseFloat(maxPrice as string) : undefined,
      search: search as string,
      featured: featured === 'true',
      newArrivals: newArrivals === 'true',
      inStock: inStock === 'true',
      sortBy: sortBy as ProductFilters['sortBy']
    }

    const pagination: PaginationParams = {
      page: Math.max(1, parseInt(page as string) || 1),
      limit: Math.min(100, Math.max(1, parseInt(limit as string) || 12))
    }

    const offset = (pagination.page - 1) * pagination.limit

    // Build dynamic WHERE clause
    const conditions: string[] = ['p.is_active = TRUE']
    const whereParams: any[] = []

    if (filters.category) {
      conditions.push('(c.slug = ? OR c.id = ?)')
      whereParams.push(filters.category, filters.category)
    }

    if (filters.brand) {
      conditions.push('(b.slug = ? OR b.id = ?)')
      whereParams.push(filters.brand, filters.brand)
    }

    if (filters.featured) {
      conditions.push('p.is_featured = TRUE')
    }

    if (filters.newArrivals) {
      conditions.push('(p.is_new_arrival = TRUE AND (p.new_arrival_until IS NULL OR p.new_arrival_until >= NOW()))')
    }

    if (filters.search) {
      conditions.push('(p.name LIKE ? OR p.description LIKE ? OR b.name LIKE ?)')
      const searchTerm = `%${filters.search}%`
      whereParams.push(searchTerm, searchTerm, searchTerm)
    }

    // Build HAVING clause for price and stock filters
    const havingConditions: string[] = []
    const havingParams: any[] = []

    if (filters.minPrice !== undefined) {
      havingConditions.push('min_price >= ?')
      havingParams.push(filters.minPrice)
    }

    if (filters.maxPrice !== undefined) {
      havingConditions.push('min_price <= ?')
      havingParams.push(filters.maxPrice)
    }

    if (filters.inStock) {
      havingConditions.push('total_stock > 0')
    }

    // Build ORDER BY clause
    let orderBy = 'p.created_at DESC'
    switch (filters.sortBy) {
      case 'price_asc':
        orderBy = 'min_price ASC'
        break
      case 'price_desc':
        orderBy = 'min_price DESC'
        break
      case 'newest':
        orderBy = 'p.created_at DESC'
        break
      case 'oldest':
        orderBy = 'p.created_at ASC'
        break
      case 'popular':
        orderBy = 'p.total_sales DESC, p.view_count DESC'
        break
      case 'name_asc':
        orderBy = 'p.name ASC'
        break
      case 'name_desc':
        orderBy = 'p.name DESC'
        break
    }

    const whereClause = conditions.join(' AND ')
    const havingClause = havingConditions.length > 0 ? `HAVING ${havingConditions.join(' AND ')}` : ''

    // Combine all params in correct order: WHERE params, then HAVING params
    const allParams = [...whereParams, ...havingParams]

    // Get total count
    const countSql = `
      SELECT COUNT(*) as total FROM (
        SELECT p.id
        FROM products p
        LEFT JOIN brands b ON p.brand_id = b.id
        LEFT JOIN categories c ON p.category_id = c.id
        LEFT JOIN product_variants pv ON p.id = pv.product_id AND pv.is_active = TRUE
        WHERE ${whereClause}
        GROUP BY p.id
        ${havingClause}
      ) as filtered_products
    `
    const countResult = await rawQuery<{ total: number }[]>(countSql, allParams)
    const total = countResult[0]?.total || 0

    // Get products
    const productsSql = `
      SELECT
        p.*,
        b.name as brand_name,
        b.slug as brand_slug,
        c.name as category_name,
        c.slug as category_slug,
        COUNT(DISTINCT pv.id) as variant_count,
        COALESCE(SUM(CASE WHEN pv.is_active = TRUE THEN pv.stock_quantity ELSE 0 END), 0) as total_stock,
        MIN(CASE WHEN pv.is_active = TRUE THEN pv.price ELSE NULL END) as min_price,
        MAX(CASE WHEN pv.is_active = TRUE THEN pv.price ELSE NULL END) as max_price,
        MIN(CASE WHEN pv.is_active = TRUE THEN pv.compare_at_price ELSE NULL END) as min_compare_price
      FROM products p
      LEFT JOIN brands b ON p.brand_id = b.id
      LEFT JOIN categories c ON p.category_id = c.id
      LEFT JOIN product_variants pv ON p.id = pv.product_id AND pv.is_active = TRUE
      WHERE ${whereClause}
      GROUP BY p.id
      ${havingClause}
      ORDER BY ${orderBy}
      LIMIT ? OFFSET ?
    `

    const products = await rawQuery<PublicProduct[]>(productsSql, [...allParams, pagination.limit, offset])

    // Get primary images for all products
    const productIds = products.map(p => p.id)
    const primaryImages = await getPrimaryImagesForProducts(productIds)

    // Add primary image to each product
    const productsWithImages = products.map(product => ({
      ...product,
      primary_image: primaryImages.get(product.id) || null
    }))

    const totalPages = Math.ceil(total / pagination.limit)

    res.status(200).json({
      success: true,
      data: {
        products: productsWithImages,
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
    console.error('Error fetching products:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to fetch products'
    })
  }
}

/**
 * Get single product by slug or ID
 * GET /api/products/:identifier
 */
export const getProduct = async (req: Request, res: Response): Promise<void> => {
  try {
    const { identifier } = req.params

    let product: ProductWithDetails | null = null

    // Check if identifier is a number (ID) or string (slug)
    const id = parseInt(identifier)
    if (!isNaN(id)) {
      product = await getProductById(id)
    } else {
      product = await getProductBySlug(identifier)
    }

    if (!product) {
      res.status(404).json({
        success: false,
        error: 'Product not found'
      })
      return
    }

    // Check if product is active
    if (!product.is_active) {
      res.status(404).json({
        success: false,
        error: 'Product not found'
      })
      return
    }

    // Get variants for the product
    const variants = await getVariantsByProductId(product.id)

    // Filter only active variants for public view
    const activeVariants = variants.filter(v => v.is_active)

    // Get brand and category info
    const [brandInfo] = await query<any[]>(
      'SELECT id, name, slug, logo FROM brands WHERE id = ?',
      [product.brand_id]
    )

    const [categoryInfo] = await query<any[]>(
      'SELECT id, name, slug FROM categories WHERE id = ?',
      [product.category_id]
    )

    // Get related products (same category, different product)
    const relatedSql = `
      SELECT
        p.*,
        b.name as brand_name,
        b.slug as brand_slug,
        c.name as category_name,
        c.slug as category_slug,
        MIN(CASE WHEN pv.is_active = TRUE THEN pv.price ELSE NULL END) as min_price,
        MAX(CASE WHEN pv.is_active = TRUE THEN pv.price ELSE NULL END) as max_price
      FROM products p
      LEFT JOIN brands b ON p.brand_id = b.id
      LEFT JOIN categories c ON p.category_id = c.id
      LEFT JOIN product_variants pv ON p.id = pv.product_id AND pv.is_active = TRUE
      WHERE p.category_id = ? AND p.id != ? AND p.is_active = TRUE
      GROUP BY p.id
      ORDER BY RAND()
      LIMIT 4
    `
    const relatedProducts = await query<PublicProduct[]>(relatedSql, [product.category_id, product.id])

    // Increment view count
    await query('UPDATE products SET view_count = view_count + 1 WHERE id = ?', [product.id])

    // Get all images for this product
    const images = await getProductImages(product.id)
    const primaryImage = images.find(img => img.is_primary)?.image_path || images[0]?.image_path || null

    // Get primary images for related products
    const relatedProductIds = relatedProducts.map(p => p.id)
    const relatedPrimaryImages = await getPrimaryImagesForProducts(relatedProductIds)
    const relatedWithImages = relatedProducts.map(rp => ({
      ...rp,
      primary_image: relatedPrimaryImages.get(rp.id) || null
    }))

    const productDetail: PublicProductDetail = {
      ...product,
      brand: brandInfo,
      category: categoryInfo,
      variants: activeVariants,
      related_products: relatedWithImages,
      images: images.map(img => ({
        id: img.id,
        url: img.image_path,
        alt_text: product.name,
        is_primary: img.is_primary,
        position: img.display_order
      })),
      primary_image: primaryImage
    }

    res.status(200).json({
      success: true,
      data: { product: productDetail }
    })
  } catch (error) {
    console.error('Error fetching product:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to fetch product'
    })
  }
}

/**
 * Get featured products
 * GET /api/products/featured
 */
export const getFeaturedProducts = async (_req: Request, res: Response): Promise<void> => {
  try {
    const sql = `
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
      WHERE p.is_active = TRUE AND p.is_featured = TRUE
      GROUP BY p.id
      ORDER BY p.created_at DESC
      LIMIT 8
    `

    const products = await query<PublicProduct[]>(sql)

    // Get primary images for featured products
    const productIds = products.map(p => p.id)
    const primaryImages = await getPrimaryImagesForProducts(productIds)
    const productsWithImages = products.map(product => ({
      ...product,
      primary_image: primaryImages.get(product.id) || null
    }))

    res.status(200).json({
      success: true,
      data: { products: productsWithImages }
    })
  } catch (error) {
    console.error('Error fetching featured products:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to fetch featured products'
    })
  }
}

/**
 * Get new arrival products
 * GET /api/products/new-arrivals
 */
export const getNewArrivals = async (_req: Request, res: Response): Promise<void> => {
  try {
    const sql = `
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
        AND p.is_new_arrival = TRUE
        AND (p.new_arrival_until IS NULL OR p.new_arrival_until >= NOW())
      GROUP BY p.id
      ORDER BY p.created_at DESC
      LIMIT 8
    `

    const products = await query<PublicProduct[]>(sql)

    // Get primary images for new arrivals
    const productIds = products.map(p => p.id)
    const primaryImages = await getPrimaryImagesForProducts(productIds)
    const productsWithImages = products.map(product => ({
      ...product,
      primary_image: primaryImages.get(product.id) || null
    }))

    res.status(200).json({
      success: true,
      data: { products: productsWithImages }
    })
  } catch (error) {
    console.error('Error fetching new arrivals:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to fetch new arrivals'
    })
  }
}

/**
 * Get best sellers
 * GET /api/products/best-sellers
 */
export const getBestSellers = async (_req: Request, res: Response): Promise<void> => {
  try {
    const sql = `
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
      WHERE p.is_active = TRUE AND p.total_sales > 0
      GROUP BY p.id
      ORDER BY p.total_sales DESC
      LIMIT 8
    `

    const products = await query<PublicProduct[]>(sql)

    // Get primary images for best sellers
    const productIds = products.map(p => p.id)
    const primaryImages = await getPrimaryImagesForProducts(productIds)
    const productsWithImages = products.map(product => ({
      ...product,
      primary_image: primaryImages.get(product.id) || null
    }))

    res.status(200).json({
      success: true,
      data: { products: productsWithImages }
    })
  } catch (error) {
    console.error('Error fetching best sellers:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to fetch best sellers'
    })
  }
}

/**
 * Search products
 * GET /api/products/search
 */
export const searchProducts = async (req: Request, res: Response): Promise<void> => {
  try {
    const { q, limit = '10' } = req.query

    if (!q || (q as string).length < 2) {
      res.status(200).json({
        success: true,
        data: { products: [] }
      })
      return
    }

    const searchTerm = `%${q}%`
    const searchLimit = Math.min(20, Math.max(1, parseInt(limit as string) || 10))

    const sql = `
      SELECT
        p.id,
        p.name,
        p.slug,
        b.name as brand_name,
        c.name as category_name,
        MIN(CASE WHEN pv.is_active = TRUE THEN pv.price ELSE NULL END) as min_price
      FROM products p
      LEFT JOIN brands b ON p.brand_id = b.id
      LEFT JOIN categories c ON p.category_id = c.id
      LEFT JOIN product_variants pv ON p.id = pv.product_id
      WHERE p.is_active = TRUE
        AND (p.name LIKE ? OR p.description LIKE ? OR b.name LIKE ? OR c.name LIKE ?)
      GROUP BY p.id
      ORDER BY
        CASE WHEN p.name LIKE ? THEN 0 ELSE 1 END,
        p.total_sales DESC
      LIMIT ?
    `

    const products = await rawQuery<any[]>(sql, [
      searchTerm, searchTerm, searchTerm, searchTerm,
      `${q}%`,
      searchLimit
    ])

    res.status(200).json({
      success: true,
      data: { products }
    })
  } catch (error) {
    console.error('Error searching products:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to search products'
    })
  }
}
