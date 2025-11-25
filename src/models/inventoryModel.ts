import { query } from '../config/database'

// Types
export type MovementType = 'order' | 'order_cancel' | 'adjustment' | 'damage' | 'restock' | 'return' | 'correction'
export type AdjustmentType = 'recount' | 'damage' | 'loss' | 'found' | 'expired' | 'restock' | 'other'
export type AdjustmentStatus = 'pending' | 'approved' | 'rejected'
export type AlertType = 'low_stock' | 'out_of_stock' | 'back_in_stock'

export interface InventoryMovement {
  id: number
  variant_id: number
  movement_type: MovementType
  quantity_change: number
  quantity_before: number
  quantity_after: number
  reference_type: string | null
  reference_id: number | null
  reason: string | null
  notes: string | null
  admin_id: number | null
  created_at: Date
}

export interface InventoryMovementWithDetails extends InventoryMovement {
  product_name?: string
  variant_sku?: string
  variant_attributes?: string
  admin_name?: string
}

export interface InventoryAdjustment {
  id: number
  adjustment_number: string
  variant_id: number
  adjustment_type: AdjustmentType
  quantity_before: number
  quantity_after: number
  quantity_change: number
  reason: string
  notes: string | null
  status: AdjustmentStatus
  created_by: number
  approved_by: number | null
  created_at: Date
  approved_at: Date | null
}

export interface CreateMovementInput {
  variant_id: number
  movement_type: MovementType
  quantity_change: number
  quantity_before: number
  quantity_after: number
  reference_type?: string
  reference_id?: number
  reason?: string
  notes?: string
  admin_id?: number
}

export interface CreateAdjustmentInput {
  variant_id: number
  adjustment_type: AdjustmentType
  quantity_change: number
  reason: string
  notes?: string
  created_by: number
}

export interface InventorySummary {
  total_products: number
  total_variants: number
  total_stock_units: number
  total_stock_value: number
  low_stock_count: number
  out_of_stock_count: number
}

// ==================== INVENTORY MOVEMENTS ====================

/**
 * Log an inventory movement
 */
export const logInventoryMovement = async (input: CreateMovementInput): Promise<number> => {
  try {
    const sql = `
      INSERT INTO inventory_movements (
        variant_id, movement_type, quantity_change, quantity_before, quantity_after,
        reference_type, reference_id, reason, notes, admin_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `
    const result = await query<any>(sql, [
      Number(input.variant_id),
      input.movement_type,
      Number(input.quantity_change),
      Number(input.quantity_before),
      Number(input.quantity_after),
      input.reference_type || null,
      input.reference_id ? Number(input.reference_id) : null,
      input.reason || null,
      input.notes || null,
      input.admin_id ? Number(input.admin_id) : null
    ])
    console.log('Inventory movement logged:', result.insertId)
    return result.insertId
  } catch (error) {
    console.error('Failed to log inventory movement:', error)
    // Don't throw - we don't want to fail the main operation if logging fails
    return 0
  }
}

/**
 * Get inventory movements with pagination and filters
 */
export const getInventoryMovements = async (
  options: {
    variant_id?: number
    product_id?: number
    movement_type?: MovementType
    from_date?: string
    to_date?: string
    page?: number
    limit?: number
  } = {}
): Promise<{ movements: InventoryMovementWithDetails[]; total: number }> => {
  const { variant_id, product_id, movement_type, from_date, to_date, page = 1, limit = 50 } = options
  // Ensure numeric values for LIMIT and OFFSET
  const numericLimit = Number(limit) || 50
  const numericOffset = (Number(page) - 1) * numericLimit

  let whereConditions: string[] = []
  let params: any[] = []

  if (variant_id) {
    whereConditions.push('im.variant_id = ?')
    params.push(Number(variant_id))
  }

  if (product_id) {
    whereConditions.push('pv.product_id = ?')
    params.push(Number(product_id))
  }

  if (movement_type) {
    whereConditions.push('im.movement_type = ?')
    params.push(movement_type)
  }

  if (from_date) {
    whereConditions.push('im.created_at >= ?')
    params.push(from_date)
  }

  if (to_date) {
    whereConditions.push('im.created_at <= ?')
    params.push(to_date + ' 23:59:59')
  }

  const whereClause = whereConditions.length > 0 ? `WHERE ${whereConditions.join(' AND ')}` : ''

  // Count total
  const countSql = `
    SELECT COUNT(*) as total
    FROM inventory_movements im
    JOIN product_variants pv ON im.variant_id = pv.id
    ${whereClause}
  `
  const countResult = await query<any[]>(countSql, params)
  const total = countResult[0]?.total || 0

  // Get movements with details - use string interpolation for LIMIT/OFFSET
  const sql = `
    SELECT
      im.*,
      p.name as product_name,
      pv.sku as variant_sku,
      u.full_name as admin_name
    FROM inventory_movements im
    JOIN product_variants pv ON im.variant_id = pv.id
    JOIN products p ON pv.product_id = p.id
    LEFT JOIN users u ON im.admin_id = u.id
    ${whereClause}
    ORDER BY im.created_at DESC
    LIMIT ${numericLimit} OFFSET ${numericOffset}
  `

  const movements = await query<InventoryMovementWithDetails[]>(sql, params)

  return { movements, total }
}

/**
 * Get movement history for a specific variant
 */
export const getVariantMovementHistory = async (
  variantId: number,
  limit: number = 50
): Promise<InventoryMovement[]> => {
  const numericLimit = Number(limit) || 50
  const sql = `
    SELECT * FROM inventory_movements
    WHERE variant_id = ?
    ORDER BY created_at DESC
    LIMIT ${numericLimit}
  `
  return query<InventoryMovement[]>(sql, [Number(variantId)])
}

// ==================== INVENTORY ADJUSTMENTS ====================

/**
 * Generate unique adjustment number
 */
const generateAdjustmentNumber = (): string => {
  const prefix = 'ADJ'
  const timestamp = Date.now().toString(36).toUpperCase()
  const random = Math.random().toString(36).substring(2, 6).toUpperCase()
  return `${prefix}-${timestamp}-${random}`
}

/**
 * Create an inventory adjustment
 */
export const createInventoryAdjustment = async (input: CreateAdjustmentInput): Promise<{ id: number; adjustment_number: string }> => {
  const adjustmentNumber = generateAdjustmentNumber()

  // Get current stock
  const variantResult = await query<any[]>(
    'SELECT stock_quantity FROM product_variants WHERE id = ?',
    [input.variant_id]
  )

  if (!variantResult[0]) {
    throw new Error('Variant not found')
  }

  const quantityBefore = variantResult[0].stock_quantity
  const quantityAfter = quantityBefore + input.quantity_change

  if (quantityAfter < 0) {
    throw new Error('Adjustment would result in negative stock')
  }

  // Create adjustment record
  const sql = `
    INSERT INTO inventory_adjustments (
      adjustment_number, variant_id, adjustment_type, quantity_before, quantity_after,
      quantity_change, reason, notes, status, created_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'approved', ?)
  `
  const result = await query<any>(sql, [
    adjustmentNumber,
    input.variant_id,
    input.adjustment_type,
    quantityBefore,
    quantityAfter,
    input.quantity_change,
    input.reason,
    input.notes || null,
    input.created_by
  ])

  // Update variant stock
  await query(
    'UPDATE product_variants SET stock_quantity = ?, updated_at = NOW() WHERE id = ?',
    [quantityAfter, input.variant_id]
  )

  // Log the movement - map adjustment type to movement type
  const movementTypeMap: Record<string, MovementType> = {
    'restock': 'restock',
    'damage': 'damage',
    'return': 'return',
    'recount': 'correction',
    'loss': 'adjustment',
    'found': 'adjustment',
    'expired': 'adjustment',
    'other': 'adjustment'
  }
  const movementType = movementTypeMap[input.adjustment_type] || 'adjustment'

  await logInventoryMovement({
    variant_id: input.variant_id,
    movement_type: movementType,
    quantity_change: input.quantity_change,
    quantity_before: quantityBefore,
    quantity_after: quantityAfter,
    reference_type: 'adjustment',
    reference_id: result.insertId,
    reason: `[${input.adjustment_type.toUpperCase()}] ${input.reason}`,
    notes: input.notes,
    admin_id: input.created_by
  })

  return { id: result.insertId, adjustment_number: adjustmentNumber }
}

/**
 * Get inventory adjustments with pagination
 */
export const getInventoryAdjustments = async (
  options: {
    variant_id?: number
    product_id?: number
    adjustment_type?: AdjustmentType
    status?: AdjustmentStatus
    from_date?: string
    to_date?: string
    page?: number
    limit?: number
  } = {}
): Promise<{ adjustments: any[]; total: number }> => {
  const { variant_id, product_id, adjustment_type, status, from_date, to_date, page = 1, limit = 50 } = options
  // Ensure numeric values for LIMIT and OFFSET
  const numericLimit = Number(limit) || 50
  const numericOffset = (Number(page) - 1) * numericLimit

  let whereConditions: string[] = []
  let params: any[] = []

  if (variant_id) {
    whereConditions.push('ia.variant_id = ?')
    params.push(Number(variant_id))
  }

  if (product_id) {
    whereConditions.push('pv.product_id = ?')
    params.push(Number(product_id))
  }

  if (adjustment_type) {
    whereConditions.push('ia.adjustment_type = ?')
    params.push(adjustment_type)
  }

  if (status) {
    whereConditions.push('ia.status = ?')
    params.push(status)
  }

  if (from_date) {
    whereConditions.push('ia.created_at >= ?')
    params.push(from_date)
  }

  if (to_date) {
    whereConditions.push('ia.created_at <= ?')
    params.push(to_date + ' 23:59:59')
  }

  const whereClause = whereConditions.length > 0 ? `WHERE ${whereConditions.join(' AND ')}` : ''

  // Count total
  const countSql = `
    SELECT COUNT(*) as total
    FROM inventory_adjustments ia
    JOIN product_variants pv ON ia.variant_id = pv.id
    ${whereClause}
  `
  const countResult = await query<any[]>(countSql, params)
  const total = countResult[0]?.total || 0

  // Get adjustments with details - use string interpolation for LIMIT/OFFSET
  const sql = `
    SELECT
      ia.*,
      p.name as product_name,
      pv.sku as variant_sku,
      u.full_name as created_by_name,
      ua.full_name as approved_by_name
    FROM inventory_adjustments ia
    JOIN product_variants pv ON ia.variant_id = pv.id
    JOIN products p ON pv.product_id = p.id
    LEFT JOIN users u ON ia.created_by = u.id
    LEFT JOIN users ua ON ia.approved_by = ua.id
    ${whereClause}
    ORDER BY ia.created_at DESC
    LIMIT ${numericLimit} OFFSET ${numericOffset}
  `

  const adjustments = await query<any[]>(sql, params)

  return { adjustments, total }
}

// ==================== INVENTORY REPORTS ====================

/**
 * Get inventory summary statistics
 */
export const getInventorySummary = async (): Promise<InventorySummary> => {
  const sql = `
    SELECT
      COUNT(DISTINCT p.id) as total_products,
      COUNT(pv.id) as total_variants,
      COALESCE(SUM(pv.stock_quantity), 0) as total_stock_units,
      COALESCE(SUM(pv.stock_quantity * COALESCE(pv.cost_price, pv.price)), 0) as total_stock_value,
      SUM(CASE WHEN pv.stock_quantity > 0 AND pv.stock_quantity <= pv.low_stock_threshold THEN 1 ELSE 0 END) as low_stock_count,
      SUM(CASE WHEN pv.stock_quantity = 0 THEN 1 ELSE 0 END) as out_of_stock_count
    FROM product_variants pv
    JOIN products p ON pv.product_id = p.id
    WHERE pv.is_active = TRUE AND p.is_active = TRUE
  `
  const result = await query<any[]>(sql)
  return result[0] || {
    total_products: 0,
    total_variants: 0,
    total_stock_units: 0,
    total_stock_value: 0,
    low_stock_count: 0,
    out_of_stock_count: 0
  }
}

/**
 * Get low stock items
 */
export const getLowStockItems = async (
  limit: number = 50
): Promise<any[]> => {
  const numericLimit = Number(limit) || 50
  const sql = `
    SELECT
      pv.id as variant_id,
      pv.sku,
      pv.stock_quantity,
      pv.low_stock_threshold,
      pv.price,
      pv.cost_price,
      p.id as product_id,
      p.name as product_name,
      c.name as category_name,
      b.name as brand_name
    FROM product_variants pv
    JOIN products p ON pv.product_id = p.id
    LEFT JOIN categories c ON p.category_id = c.id
    LEFT JOIN brands b ON p.brand_id = b.id
    WHERE pv.is_active = TRUE
      AND p.is_active = TRUE
      AND pv.stock_quantity <= pv.low_stock_threshold
    ORDER BY pv.stock_quantity ASC, pv.low_stock_threshold DESC
    LIMIT ${numericLimit}
  `
  return query<any[]>(sql)
}

/**
 * Get out of stock items
 */
export const getOutOfStockItems = async (
  limit: number = 50
): Promise<any[]> => {
  const numericLimit = Number(limit) || 50
  const sql = `
    SELECT
      pv.id as variant_id,
      pv.sku,
      pv.stock_quantity,
      pv.price,
      p.id as product_id,
      p.name as product_name,
      c.name as category_name,
      b.name as brand_name,
      pv.updated_at as last_updated
    FROM product_variants pv
    JOIN products p ON pv.product_id = p.id
    LEFT JOIN categories c ON p.category_id = c.id
    LEFT JOIN brands b ON p.brand_id = b.id
    WHERE pv.is_active = TRUE
      AND p.is_active = TRUE
      AND pv.stock_quantity = 0
    ORDER BY pv.updated_at DESC
    LIMIT ${numericLimit}
  `
  return query<any[]>(sql)
}

/**
 * Get stock valuation by category
 */
export const getStockValuationByCategory = async (): Promise<any[]> => {
  const sql = `
    SELECT
      c.id as category_id,
      c.name as category_name,
      COUNT(DISTINCT p.id) as product_count,
      COUNT(pv.id) as variant_count,
      COALESCE(SUM(pv.stock_quantity), 0) as total_units,
      COALESCE(SUM(pv.stock_quantity * COALESCE(pv.cost_price, pv.price)), 0) as cost_value,
      COALESCE(SUM(pv.stock_quantity * pv.price), 0) as retail_value
    FROM categories c
    LEFT JOIN products p ON c.id = p.category_id AND p.is_active = TRUE
    LEFT JOIN product_variants pv ON p.id = pv.product_id AND pv.is_active = TRUE
    GROUP BY c.id, c.name
    ORDER BY retail_value DESC
  `
  return query<any[]>(sql)
}

/**
 * Get movement summary for date range
 */
export const getMovementSummary = async (
  fromDate: string,
  toDate: string
): Promise<any> => {
  const sql = `
    SELECT
      movement_type,
      COUNT(*) as movement_count,
      SUM(ABS(quantity_change)) as total_units,
      SUM(CASE WHEN quantity_change > 0 THEN quantity_change ELSE 0 END) as units_in,
      SUM(CASE WHEN quantity_change < 0 THEN ABS(quantity_change) ELSE 0 END) as units_out
    FROM inventory_movements
    WHERE created_at >= ? AND created_at <= ?
    GROUP BY movement_type
  `
  const results = await query<any[]>(sql, [fromDate, toDate + ' 23:59:59'])

  // Calculate totals
  let totalIn = 0
  let totalOut = 0
  results.forEach(r => {
    totalIn += r.units_in || 0
    totalOut += r.units_out || 0
  })

  return {
    by_type: results,
    total_movements: results.reduce((sum, r) => sum + r.movement_count, 0),
    total_units_in: totalIn,
    total_units_out: totalOut,
    net_change: totalIn - totalOut
  }
}

/**
 * Get all inventory items with stock details
 */
export const getAllInventoryItems = async (
  options: {
    search?: string
    category_id?: number
    brand_id?: number
    stock_status?: 'all' | 'in_stock' | 'low_stock' | 'out_of_stock'
    page?: number
    limit?: number
  } = {}
): Promise<{ items: any[]; total: number }> => {
  const { search, category_id, brand_id, stock_status = 'all', page = 1, limit = 50 } = options
  // Ensure numeric values for LIMIT and OFFSET
  const numericLimit = Number(limit) || 50
  const numericOffset = (Number(page) - 1) * numericLimit

  let whereConditions: string[] = ['pv.is_active = TRUE', 'p.is_active = TRUE']
  let params: any[] = []

  if (search) {
    whereConditions.push('(p.name LIKE ? OR pv.sku LIKE ?)')
    const searchTerm = `%${search}%`
    params.push(searchTerm, searchTerm)
  }

  if (category_id) {
    whereConditions.push('p.category_id = ?')
    params.push(Number(category_id))
  }

  if (brand_id) {
    whereConditions.push('p.brand_id = ?')
    params.push(Number(brand_id))
  }

  if (stock_status === 'in_stock') {
    whereConditions.push('pv.stock_quantity > pv.low_stock_threshold')
  } else if (stock_status === 'low_stock') {
    whereConditions.push('pv.stock_quantity > 0 AND pv.stock_quantity <= pv.low_stock_threshold')
  } else if (stock_status === 'out_of_stock') {
    whereConditions.push('pv.stock_quantity = 0')
  }

  const whereClause = `WHERE ${whereConditions.join(' AND ')}`

  // Count total
  const countSql = `
    SELECT COUNT(*) as total
    FROM product_variants pv
    JOIN products p ON pv.product_id = p.id
    ${whereClause}
  `
  const countResult = await query<any[]>(countSql, params)
  const total = countResult[0]?.total || 0

  // Get items - use string interpolation for LIMIT/OFFSET to avoid mysql2 type issues
  const sql = `
    SELECT
      pv.id as variant_id,
      pv.sku,
      pv.stock_quantity,
      pv.low_stock_threshold,
      pv.price,
      pv.cost_price,
      pv.updated_at,
      p.id as product_id,
      p.name as product_name,
      c.name as category_name,
      b.name as brand_name,
      CASE
        WHEN pv.stock_quantity = 0 THEN 'out_of_stock'
        WHEN pv.stock_quantity <= pv.low_stock_threshold THEN 'low_stock'
        ELSE 'in_stock'
      END as stock_status
    FROM product_variants pv
    JOIN products p ON pv.product_id = p.id
    LEFT JOIN categories c ON p.category_id = c.id
    LEFT JOIN brands b ON p.brand_id = b.id
    ${whereClause}
    ORDER BY p.name ASC, pv.sku ASC
    LIMIT ${numericLimit} OFFSET ${numericOffset}
  `

  const items = await query<any[]>(sql, params)

  return { items, total }
}

/**
 * Bulk update stock quantities
 */
export const bulkUpdateStock = async (
  updates: { variant_id: number; new_quantity: number }[],
  adminId: number,
  reason: string = 'Bulk stock update'
): Promise<{ success: number; failed: number; errors: string[] }> => {
  let success = 0
  let failed = 0
  const errors: string[] = []

  for (const update of updates) {
    try {
      // Get current stock
      const variantResult = await query<any[]>(
        'SELECT stock_quantity FROM product_variants WHERE id = ?',
        [update.variant_id]
      )

      if (!variantResult[0]) {
        errors.push(`Variant ${update.variant_id} not found`)
        failed++
        continue
      }

      const quantityBefore = variantResult[0].stock_quantity
      const quantityChange = update.new_quantity - quantityBefore

      // Update stock
      await query(
        'UPDATE product_variants SET stock_quantity = ?, updated_at = NOW() WHERE id = ?',
        [update.new_quantity, update.variant_id]
      )

      // Log movement
      await logInventoryMovement({
        variant_id: update.variant_id,
        movement_type: 'correction',
        quantity_change: quantityChange,
        quantity_before: quantityBefore,
        quantity_after: update.new_quantity,
        reason,
        admin_id: adminId
      })

      success++
    } catch (error: any) {
      errors.push(`Variant ${update.variant_id}: ${error.message}`)
      failed++
    }
  }

  return { success, failed, errors }
}
