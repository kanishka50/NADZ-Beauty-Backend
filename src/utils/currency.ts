import { query } from '../config/database'

export interface ExchangeRate {
  lkr_to_sgd: number
  sgd_to_lkr: number
  updated_at: Date
}

/**
 * Get current exchange rates from database
 */
export const getExchangeRates = async (): Promise<ExchangeRate> => {
  const sql = `
    SELECT
      CAST(MAX(CASE WHEN setting_key = 'lkr_to_sgd_rate' THEN setting_value END) AS DECIMAL(10,6)) as lkr_to_sgd,
      CAST(MAX(CASE WHEN setting_key = 'sgd_to_lkr_rate' THEN setting_value END) AS DECIMAL(10,6)) as sgd_to_lkr,
      MAX(CASE WHEN setting_key = 'exchange_rate_updated_at' THEN setting_value END) as updated_at
    FROM site_settings
    WHERE setting_key IN ('lkr_to_sgd_rate', 'sgd_to_lkr_rate', 'exchange_rate_updated_at')
  `

  const [result] = await query<any[]>(sql)
  return {
    lkr_to_sgd: parseFloat(result.lkr_to_sgd),
    sgd_to_lkr: parseFloat(result.sgd_to_lkr),
    updated_at: new Date(result.updated_at),
  }
}

/**
 * Convert LKR amount to SGD
 */
export const convertLKRtoSGD = async (amountLKR: number): Promise<number> => {
  const rates = await getExchangeRates()
  return parseFloat((amountLKR * rates.lkr_to_sgd).toFixed(2))
}

/**
 * Convert SGD amount to LKR
 */
export const convertSGDtoLKR = async (amountSGD: number): Promise<number> => {
  const rates = await getExchangeRates()
  return parseFloat((amountSGD * rates.sgd_to_lkr).toFixed(2))
}

/**
 * Update exchange rate (Admin only)
 */
export const updateExchangeRate = async (
  lkrToSgdRate: number,
  adminId: number
): Promise<void> => {
  const sql = 'CALL sp_update_exchange_rate(?, ?)'
  await query(sql, [lkrToSgdRate, adminId])
}
