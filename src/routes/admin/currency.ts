import { Router, Response } from 'express'
import { authenticate, isAdmin } from '../../middleware/auth'
import { updateExchangeRate, getExchangeRates } from '../../utils/currency'
import { successResponse, errorResponse } from '../../utils/response'
import { AuthRequest } from '../../types'

const router = Router()

// All admin routes require authentication and admin role
router.use(authenticate, isAdmin)

// Get current exchange rates
router.get('/rates', async (_req: AuthRequest, res: Response) => {
  try {
    const rates = await getExchangeRates()
    successResponse(res, rates)
  } catch (error) {
    errorResponse(res, 'Failed to get exchange rates', 500)
  }
})

// Update exchange rate
router.post('/update-rate', async (req: AuthRequest, res: Response) => {
  try {
    const { lkr_to_sgd_rate } = req.body

    if (!lkr_to_sgd_rate || lkr_to_sgd_rate <= 0) {
      return errorResponse(res, 'Invalid exchange rate', 400)
    }

    await updateExchangeRate(lkr_to_sgd_rate, req.user!.id)
    const updatedRates = await getExchangeRates()

    successResponse(res, updatedRates, 'Exchange rate updated successfully')
  } catch (error) {
    errorResponse(res, 'Failed to update exchange rate', 500)
  }
})

export default router
