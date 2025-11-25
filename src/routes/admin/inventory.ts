import { Router } from 'express'
import { authenticate, isAdmin } from '../../middleware/auth'
import {
  getSummary,
  getItems,
  getLowStock,
  getOutOfStock,
  getMovements,
  getAdjustments,
  createAdjustment,
  bulkUpdate,
  getValuationReport,
  getMovementReport
} from '../../controllers/admin/inventoryController'

const router = Router()

// All routes require admin authentication
router.use(authenticate, isAdmin)

// Summary and overview
router.get('/summary', getSummary)
router.get('/items', getItems)
router.get('/low-stock', getLowStock)
router.get('/out-of-stock', getOutOfStock)

// Movements (history)
router.get('/movements', getMovements)

// Adjustments
router.get('/adjustments', getAdjustments)
router.post('/adjustments', createAdjustment)

// Bulk operations
router.post('/bulk-update', bulkUpdate)

// Reports
router.get('/reports/valuation', getValuationReport)
router.get('/reports/movements', getMovementReport)

export default router
