import { query } from '../config/database'

export interface Address {
  id: number
  user_id: number
  address_type: 'shipping' | 'billing' | 'both'
  full_name: string
  phone: string
  address_line1: string
  address_line2: string | null
  city: string
  state: string
  postal_code: string
  country: string
  is_default: boolean
  created_at: Date
  updated_at: Date
}

export interface CreateAddressInput {
  user_id: number
  address_type?: 'shipping' | 'billing' | 'both'
  full_name: string
  phone: string
  address_line1: string
  address_line2?: string
  city: string
  state: string
  postal_code: string
  country?: string
  is_default?: boolean
}

/**
 * Create a new address
 */
export const createAddress = async (input: CreateAddressInput): Promise<number> => {
  // If this is set as default, unset other defaults first
  if (input.is_default) {
    await query(
      'UPDATE addresses SET is_default = FALSE WHERE user_id = ? AND address_type = ?',
      [input.user_id, input.address_type || 'shipping']
    )
  }

  const sql = `
    INSERT INTO addresses (
      user_id, address_type, full_name, phone, address_line1, address_line2,
      city, state, postal_code, country, is_default
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `
  const result = await query<any>(sql, [
    input.user_id,
    input.address_type || 'shipping',
    input.full_name,
    input.phone,
    input.address_line1,
    input.address_line2 || null,
    input.city,
    input.state,
    input.postal_code,
    input.country || 'Sri Lanka',
    input.is_default || false
  ])
  return result.insertId
}

/**
 * Get all addresses for a user
 */
export const getAddressesByUserId = async (userId: number): Promise<Address[]> => {
  const sql = `
    SELECT * FROM addresses
    WHERE user_id = ?
    ORDER BY is_default DESC, created_at DESC
  `
  return await query<Address[]>(sql, [userId])
}

/**
 * Get a single address by ID
 */
export const getAddressById = async (id: number, userId: number): Promise<Address | null> => {
  const sql = 'SELECT * FROM addresses WHERE id = ? AND user_id = ?'
  const rows = await query<Address[]>(sql, [id, userId])
  return rows[0] || null
}

/**
 * Get user's default address
 */
export const getDefaultAddress = async (userId: number, addressType: string = 'shipping'): Promise<Address | null> => {
  const sql = `
    SELECT * FROM addresses
    WHERE user_id = ? AND (address_type = ? OR address_type = 'both') AND is_default = TRUE
    LIMIT 1
  `
  const rows = await query<Address[]>(sql, [userId, addressType])
  return rows[0] || null
}

/**
 * Update an address
 */
export const updateAddress = async (
  id: number,
  userId: number,
  input: Partial<CreateAddressInput>
): Promise<boolean> => {
  // If setting as default, unset other defaults first
  if (input.is_default) {
    await query(
      'UPDATE addresses SET is_default = FALSE WHERE user_id = ? AND id != ?',
      [userId, id]
    )
  }

  const fields: string[] = []
  const values: any[] = []

  if (input.address_type !== undefined) {
    fields.push('address_type = ?')
    values.push(input.address_type)
  }
  if (input.full_name !== undefined) {
    fields.push('full_name = ?')
    values.push(input.full_name)
  }
  if (input.phone !== undefined) {
    fields.push('phone = ?')
    values.push(input.phone)
  }
  if (input.address_line1 !== undefined) {
    fields.push('address_line1 = ?')
    values.push(input.address_line1)
  }
  if (input.address_line2 !== undefined) {
    fields.push('address_line2 = ?')
    values.push(input.address_line2)
  }
  if (input.city !== undefined) {
    fields.push('city = ?')
    values.push(input.city)
  }
  if (input.state !== undefined) {
    fields.push('state = ?')
    values.push(input.state)
  }
  if (input.postal_code !== undefined) {
    fields.push('postal_code = ?')
    values.push(input.postal_code)
  }
  if (input.country !== undefined) {
    fields.push('country = ?')
    values.push(input.country)
  }
  if (input.is_default !== undefined) {
    fields.push('is_default = ?')
    values.push(input.is_default)
  }

  if (fields.length === 0) return false

  values.push(id, userId)
  const sql = `UPDATE addresses SET ${fields.join(', ')} WHERE id = ? AND user_id = ?`
  const result = await query<any>(sql, values)
  return result.affectedRows > 0
}

/**
 * Delete an address
 */
export const deleteAddress = async (id: number, userId: number): Promise<boolean> => {
  const sql = 'DELETE FROM addresses WHERE id = ? AND user_id = ?'
  const result = await query<any>(sql, [id, userId])
  return result.affectedRows > 0
}

/**
 * Set address as default
 */
export const setDefaultAddress = async (id: number, userId: number): Promise<boolean> => {
  // First, unset all defaults for this user
  await query('UPDATE addresses SET is_default = FALSE WHERE user_id = ?', [userId])

  // Then set the specified address as default
  const sql = 'UPDATE addresses SET is_default = TRUE WHERE id = ? AND user_id = ?'
  const result = await query<any>(sql, [id, userId])
  return result.affectedRows > 0
}
