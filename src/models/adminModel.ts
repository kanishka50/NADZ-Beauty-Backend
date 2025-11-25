import { query } from '../config/database'
import { RowDataPacket } from 'mysql2'

export interface Admin {
  id: number
  name: string
  email: string
  password: string
  phone?: string
  profile_photo?: string
  last_login_at?: Date
  last_login_ip?: string
  is_active: boolean
  created_at: Date
  updated_at: Date
}

/**
 * Find admin by email
 */
export const findAdminByEmail = async (email: string): Promise<Admin | null> => {
  const sql = `
    SELECT id, name, email, password, phone, profile_photo,
           last_login_at, last_login_ip, is_active, created_at, updated_at
    FROM admins
    WHERE email = ? AND is_active = TRUE
    LIMIT 1
  `

  const result = await query<RowDataPacket[]>(sql, [email])

  if (result.length === 0) {
    return null
  }

  return result[0] as Admin
}

/**
 * Find admin by ID
 */
export const findAdminById = async (id: number): Promise<Admin | null> => {
  const sql = `
    SELECT id, name, email, phone, profile_photo,
           last_login_at, last_login_ip, is_active, created_at, updated_at
    FROM admins
    WHERE id = ? AND is_active = TRUE
    LIMIT 1
  `

  const result = await query<RowDataPacket[]>(sql, [id])

  if (result.length === 0) {
    return null
  }

  return result[0] as Admin
}

/**
 * Update admin last login
 */
export const updateAdminLastLogin = async (
  adminId: number,
  ipAddress: string
): Promise<void> => {
  const sql = `
    UPDATE admins
    SET last_login_at = NOW(), last_login_ip = ?
    WHERE id = ?
  `

  await query(sql, [ipAddress, adminId])
}

/**
 * Update admin password
 */
export const updateAdminPassword = async (
  adminId: number,
  hashedPassword: string
): Promise<void> => {
  const sql = `
    UPDATE admins
    SET password = ?, updated_at = NOW()
    WHERE id = ?
  `

  await query(sql, [hashedPassword, adminId])
}

/**
 * Update admin profile
 */
export const updateAdminProfile = async (
  adminId: number,
  data: { name?: string; email?: string; phone?: string; profile_photo?: string }
): Promise<void> => {
  const fields: string[] = []
  const values: any[] = []

  if (data.name) {
    fields.push('name = ?')
    values.push(data.name)
  }

  if (data.email) {
    fields.push('email = ?')
    values.push(data.email)
  }

  if (data.phone !== undefined) {
    fields.push('phone = ?')
    values.push(data.phone)
  }

  if (data.profile_photo !== undefined) {
    fields.push('profile_photo = ?')
    values.push(data.profile_photo)
  }

  if (fields.length === 0) {
    return
  }

  fields.push('updated_at = NOW()')
  values.push(adminId)

  const sql = `UPDATE admins SET ${fields.join(', ')} WHERE id = ?`

  await query(sql, values)
}

/**
 * Log admin activity
 */
export const logAdminActivity = async (
  adminId: number,
  activityType: string,
  description: string,
  ipAddress?: string
): Promise<void> => {
  const sql = `
    INSERT INTO admin_activity_logs (admin_id, activity_type, description, ip_address)
    VALUES (?, ?, ?, ?)
  `

  await query(sql, [adminId, activityType, description, ipAddress || null])
}
