import { Response } from 'express'
import { AuthRequest } from '../../types'
import {
  getInventoryMovements,
  getInventoryAdjustments,
  createInventoryAdjustment,
  getInventorySummary,
  getLowStockItems,
  getOutOfStockItems,
  getStockValuationByCategory,
  getMovementSummary,
  getAllInventoryItems,
  bulkUpdateStock,
  MovementType,
  AdjustmentType
} from '../../models/inventoryModel'
import { successResponse, errorResponse } from '../../utils/response'

/**
 * Get inventory summary statistics
 * GET /api/admin/inventory/summary
 */
export const getSummary = async (_req: AuthRequest, res: Response) => {
  try {
    const summary = await getInventorySummary()
    successResponse(res, summary)
  } catch (error) {
    console.error('Error getting inventory summary:', error)
    errorResponse(res, 'Failed to get inventory summary', 500)
  }
}

/**
 * Get all inventory items with filtering and pagination
 * GET /api/admin/inventory/items
 */
export const getItems = async (req: AuthRequest, res: Response) => {
  try {
    const {
      search,
      category_id,
      brand_id,
      stock_status,
      page = '1',
      limit = '50'
    } = req.query

    const result = await getAllInventoryItems({
      search: search as string,
      category_id: category_id ? parseInt(category_id as string) : undefined,
      brand_id: brand_id ? parseInt(brand_id as string) : undefined,
      stock_status: stock_status as 'all' | 'in_stock' | 'low_stock' | 'out_of_stock',
      page: parseInt(page as string),
      limit: Math.min(100, parseInt(limit as string))
    })

    successResponse(res, {
      items: result.items,
      pagination: {
        page: parseInt(page as string),
        limit: parseInt(limit as string),
        total: result.total,
        totalPages: Math.ceil(result.total / parseInt(limit as string))
      }
    })
  } catch (error) {
    console.error('Error getting inventory items:', error)
    errorResponse(res, 'Failed to get inventory items', 500)
  }
}

/**
 * Get low stock items
 * GET /api/admin/inventory/low-stock
 */
export const getLowStock = async (req: AuthRequest, res: Response) => {
  try {
    const limit = parseInt(req.query.limit as string) || 50
    const items = await getLowStockItems(limit)
    successResponse(res, { items, count: items.length })
  } catch (error) {
    console.error('Error getting low stock items:', error)
    errorResponse(res, 'Failed to get low stock items', 500)
  }
}

/**
 * Get out of stock items
 * GET /api/admin/inventory/out-of-stock
 */
export const getOutOfStock = async (req: AuthRequest, res: Response) => {
  try {
    const limit = parseInt(req.query.limit as string) || 50
    const items = await getOutOfStockItems(limit)
    successResponse(res, { items, count: items.length })
  } catch (error) {
    console.error('Error getting out of stock items:', error)
    errorResponse(res, 'Failed to get out of stock items', 500)
  }
}

/**
 * Get inventory movements (history)
 * GET /api/admin/inventory/movements
 */
export const getMovements = async (req: AuthRequest, res: Response) => {
  try {
    const {
      variant_id,
      product_id,
      movement_type,
      from_date,
      to_date,
      page = '1',
      limit = '50'
    } = req.query

    const result = await getInventoryMovements({
      variant_id: variant_id ? parseInt(variant_id as string) : undefined,
      product_id: product_id ? parseInt(product_id as string) : undefined,
      movement_type: movement_type as MovementType,
      from_date: from_date as string,
      to_date: to_date as string,
      page: parseInt(page as string),
      limit: Math.min(100, parseInt(limit as string))
    })

    successResponse(res, {
      movements: result.movements,
      pagination: {
        page: parseInt(page as string),
        limit: parseInt(limit as string),
        total: result.total,
        totalPages: Math.ceil(result.total / parseInt(limit as string))
      }
    })
  } catch (error) {
    console.error('Error getting inventory movements:', error)
    errorResponse(res, 'Failed to get inventory movements', 500)
  }
}

/**
 * Get inventory adjustments
 * GET /api/admin/inventory/adjustments
 */
export const getAdjustments = async (req: AuthRequest, res: Response) => {
  try {
    const {
      variant_id,
      product_id,
      adjustment_type,
      status,
      from_date,
      to_date,
      page = '1',
      limit = '50'
    } = req.query

    const result = await getInventoryAdjustments({
      variant_id: variant_id ? parseInt(variant_id as string) : undefined,
      product_id: product_id ? parseInt(product_id as string) : undefined,
      adjustment_type: adjustment_type as AdjustmentType,
      status: status as 'pending' | 'approved' | 'rejected',
      from_date: from_date as string,
      to_date: to_date as string,
      page: parseInt(page as string),
      limit: Math.min(100, parseInt(limit as string))
    })

    successResponse(res, {
      adjustments: result.adjustments,
      pagination: {
        page: parseInt(page as string),
        limit: parseInt(limit as string),
        total: result.total,
        totalPages: Math.ceil(result.total / parseInt(limit as string))
      }
    })
  } catch (error) {
    console.error('Error getting inventory adjustments:', error)
    errorResponse(res, 'Failed to get inventory adjustments', 500)
  }
}

/**
 * Create inventory adjustment
 * POST /api/admin/inventory/adjustments
 */
export const createAdjustment = async (req: AuthRequest, res: Response) => {
  try {
    const { variant_id, adjustment_type, quantity_change, reason, notes } = req.body

    // Validation
    if (!variant_id || !adjustment_type || quantity_change === undefined || !reason) {
      return errorResponse(res, 'variant_id, adjustment_type, quantity_change, and reason are required', 400)
    }

    const validTypes: AdjustmentType[] = ['recount', 'damage', 'loss', 'found', 'expired', 'restock', 'other']
    if (!validTypes.includes(adjustment_type)) {
      return errorResponse(res, `Invalid adjustment_type. Must be one of: ${validTypes.join(', ')}`, 400)
    }

    const result = await createInventoryAdjustment({
      variant_id: parseInt(variant_id),
      adjustment_type,
      quantity_change: parseInt(quantity_change),
      reason,
      notes,
      created_by: req.user!.id
    })

    successResponse(res, result, 'Inventory adjustment created successfully')
  } catch (error: any) {
    console.error('Error creating inventory adjustment:', error)
    errorResponse(res, error.message || 'Failed to create inventory adjustment', 400)
  }
}

/**
 * Bulk update stock quantities
 * POST /api/admin/inventory/bulk-update
 */
export const bulkUpdate = async (req: AuthRequest, res: Response) => {
  try {
    const { updates, reason } = req.body

    if (!Array.isArray(updates) || updates.length === 0) {
      return errorResponse(res, 'updates array is required', 400)
    }

    // Validate updates format
    for (const update of updates) {
      if (!update.variant_id || update.new_quantity === undefined) {
        return errorResponse(res, 'Each update must have variant_id and new_quantity', 400)
      }
      if (update.new_quantity < 0) {
        return errorResponse(res, 'new_quantity cannot be negative', 400)
      }
    }

    const result = await bulkUpdateStock(
      updates,
      req.user!.id,
      reason || 'Bulk stock update'
    )

    successResponse(res, result, `Updated ${result.success} items. ${result.failed} failed.`)
  } catch (error) {
    console.error('Error bulk updating stock:', error)
    errorResponse(res, 'Failed to bulk update stock', 500)
  }
}

/**
 * Get stock valuation report by category
 * GET /api/admin/inventory/reports/valuation
 */
export const getValuationReport = async (_req: AuthRequest, res: Response) => {
  try {
    const valuation = await getStockValuationByCategory()

    // Calculate totals
    const totals = valuation.reduce(
      (acc, cat) => ({
        total_units: acc.total_units + (cat.total_units || 0),
        cost_value: acc.cost_value + parseFloat(cat.cost_value || 0),
        retail_value: acc.retail_value + parseFloat(cat.retail_value || 0)
      }),
      { total_units: 0, cost_value: 0, retail_value: 0 }
    )

    successResponse(res, {
      by_category: valuation,
      totals
    })
  } catch (error) {
    console.error('Error getting valuation report:', error)
    errorResponse(res, 'Failed to get valuation report', 500)
  }
}

/**
 * Get movement summary report
 * GET /api/admin/inventory/reports/movements
 */
export const getMovementReport = async (req: AuthRequest, res: Response) => {
  try {
    const { from_date, to_date } = req.query

    if (!from_date || !to_date) {
      return errorResponse(res, 'from_date and to_date are required', 400)
    }

    const summary = await getMovementSummary(from_date as string, to_date as string)
    successResponse(res, {
      ...summary,
      period: { from: from_date, to: to_date }
    })
  } catch (error) {
    console.error('Error getting movement report:', error)
    errorResponse(res, 'Failed to get movement report', 500)
  }
}
