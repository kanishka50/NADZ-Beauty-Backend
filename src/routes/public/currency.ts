import { Router } from 'express'
import { getExchangeRates } from '../../utils/currency'
import { successResponse, errorResponse } from '../../utils/response'

const router = Router()

// Get current exchange rates (public)
router.get('/rates', async (_req, res) => {
  try {
    const rates = await getExchangeRates()
    successResponse(res, rates, 'Exchange rates retrieved successfully')
  } catch (error) {
    errorResponse(res, 'Failed to retrieve exchange rates', 500)
  }
})

export default router
