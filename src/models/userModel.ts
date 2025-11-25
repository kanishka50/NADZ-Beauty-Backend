import { query } from '../config/database'
import { RowDataPacket, ResultSetHeader } from 'mysql2'
import crypto from 'crypto'

// User interface matching the updated database schema (without country_id, lockout fields)
export interface User {
  id: number
  full_name: string
  email: string
  password: string
  phone?: string
  is_active: boolean
  is_blocked: boolean
  last_login_at?: Date
  last_login_ip?: string
  remember_token?: string
  email_verified_at?: Date
  email_verified_token?: string
  password_reset_token?: string
  password_reset_expires_at?: Date
  newsletter_subscribed: boolean
  receive_order_updates: boolean
  receive_promotional_emails: boolean
  created_at: Date
  updated_at: Date
  deleted_at?: Date
}

// User without sensitive data (for API responses)
export interface SafeUser {
  id: number
  full_name: string
  email: string
  phone?: string
  is_active: boolean
  email_verified_at?: Date
  newsletter_subscribed: boolean
  receive_order_updates: boolean
  receive_promotional_emails: boolean
  created_at: Date
}

// Registration data
export interface CreateUserData {
  full_name: string
  email: string
  password: string
  phone?: string
  newsletter_subscribed?: boolean
}

/**
 * Find user by email
 */
export const findUserByEmail = async (email: string): Promise<User | null> => {
  const sql = `
    SELECT id, full_name, email, password, phone, is_active, is_blocked,
           last_login_at, last_login_ip, email_verified_at, email_verified_token,
           password_reset_token, password_reset_expires_at,
           newsletter_subscribed, receive_order_updates, receive_promotional_emails,
           created_at, updated_at, deleted_at
    FROM users
    WHERE email = ? AND deleted_at IS NULL
    LIMIT 1
  `

  const result = await query<RowDataPacket[]>(sql, [email])

  if (result.length === 0) {
    return null
  }

  return result[0] as User
}

/**
 * Find user by ID
 */
export const findUserById = async (id: number): Promise<User | null> => {
  const sql = `
    SELECT id, full_name, email, password, phone, is_active, is_blocked,
           last_login_at, last_login_ip, email_verified_at, email_verified_token,
           password_reset_token, password_reset_expires_at,
           newsletter_subscribed, receive_order_updates, receive_promotional_emails,
           created_at, updated_at, deleted_at
    FROM users
    WHERE id = ? AND deleted_at IS NULL
    LIMIT 1
  `

  const result = await query<RowDataPacket[]>(sql, [id])

  if (result.length === 0) {
    return null
  }

  return result[0] as User
}

/**
 * Find user by email verification token
 */
export const findUserByEmailToken = async (token: string): Promise<User | null> => {
  const sql = `
    SELECT id, full_name, email, email_verified_at, email_verified_token
    FROM users
    WHERE email_verified_token = ? AND deleted_at IS NULL
    LIMIT 1
  `

  const result = await query<RowDataPacket[]>(sql, [token])

  if (result.length === 0) {
    return null
  }

  return result[0] as User
}

/**
 * Find user by password reset token
 */
export const findUserByResetToken = async (token: string): Promise<User | null> => {
  const sql = `
    SELECT id, full_name, email, password_reset_token, password_reset_expires_at
    FROM users
    WHERE password_reset_token = ?
      AND password_reset_expires_at > NOW()
      AND deleted_at IS NULL
    LIMIT 1
  `

  const result = await query<RowDataPacket[]>(sql, [token])

  if (result.length === 0) {
    return null
  }

  return result[0] as User
}

/**
 * Check if email already exists
 */
export const emailExists = async (email: string): Promise<boolean> => {
  const sql = `
    SELECT COUNT(*) as count FROM users WHERE email = ? AND deleted_at IS NULL
  `

  const result = await query<RowDataPacket[]>(sql, [email])
  return result[0].count > 0
}

/**
 * Create new user
 */
export const createUser = async (data: CreateUserData): Promise<number> => {
  // Generate email verification token
  const emailToken = crypto.randomBytes(32).toString('hex')

  const sql = `
    INSERT INTO users (
      full_name, email, password, phone,
      newsletter_subscribed, email_verified_token,
      is_active, is_blocked, receive_order_updates, receive_promotional_emails,
      created_at, updated_at
    )
    VALUES (?, ?, ?, ?, ?, ?, TRUE, FALSE, TRUE, TRUE, NOW(), NOW())
  `

  const result = await query<ResultSetHeader>(sql, [
    data.full_name,
    data.email,
    data.password, // Should already be hashed
    data.phone || null,
    data.newsletter_subscribed || false,
    emailToken
  ])

  return result.insertId
}

/**
 * Verify user email
 */
export const verifyUserEmail = async (userId: number): Promise<void> => {
  const sql = `
    UPDATE users
    SET email_verified_at = NOW(),
        email_verified_token = NULL,
        updated_at = NOW()
    WHERE id = ?
  `

  await query(sql, [userId])
}

/**
 * Update user last login
 */
export const updateUserLastLogin = async (
  userId: number,
  ipAddress: string
): Promise<void> => {
  const sql = `
    UPDATE users
    SET last_login_at = NOW(), last_login_ip = ?
    WHERE id = ?
  `

  await query(sql, [ipAddress, userId])
}

/**
 * Generate password reset token
 */
export const createPasswordResetToken = async (userId: number): Promise<string> => {
  const token = crypto.randomBytes(32).toString('hex')

  // Token expires in 1 hour
  const sql = `
    UPDATE users
    SET password_reset_token = ?,
        password_reset_expires_at = DATE_ADD(NOW(), INTERVAL 1 HOUR),
        updated_at = NOW()
    WHERE id = ?
  `

  await query(sql, [token, userId])
  return token
}

/**
 * Reset user password
 */
export const resetUserPassword = async (
  userId: number,
  hashedPassword: string
): Promise<void> => {
  const sql = `
    UPDATE users
    SET password = ?,
        password_reset_token = NULL,
        password_reset_expires_at = NULL,
        updated_at = NOW()
    WHERE id = ?
  `

  await query(sql, [hashedPassword, userId])
}

/**
 * Update user password (for logged in users)
 */
export const updateUserPassword = async (
  userId: number,
  hashedPassword: string
): Promise<void> => {
  const sql = `
    UPDATE users
    SET password = ?, updated_at = NOW()
    WHERE id = ?
  `

  await query(sql, [hashedPassword, userId])
}

/**
 * Update user profile
 */
export const updateUserProfile = async (
  userId: number,
  data: {
    full_name?: string
    phone?: string
    newsletter_subscribed?: boolean
    receive_order_updates?: boolean
    receive_promotional_emails?: boolean
  }
): Promise<void> => {
  const fields: string[] = []
  const values: any[] = []

  if (data.full_name !== undefined) {
    fields.push('full_name = ?')
    values.push(data.full_name)
  }

  if (data.phone !== undefined) {
    fields.push('phone = ?')
    values.push(data.phone)
  }

  if (data.newsletter_subscribed !== undefined) {
    fields.push('newsletter_subscribed = ?')
    values.push(data.newsletter_subscribed)
  }

  if (data.receive_order_updates !== undefined) {
    fields.push('receive_order_updates = ?')
    values.push(data.receive_order_updates)
  }

  if (data.receive_promotional_emails !== undefined) {
    fields.push('receive_promotional_emails = ?')
    values.push(data.receive_promotional_emails)
  }

  if (fields.length === 0) {
    return
  }

  fields.push('updated_at = NOW()')
  values.push(userId)

  const sql = `UPDATE users SET ${fields.join(', ')} WHERE id = ?`

  await query(sql, values)
}

/**
 * Regenerate email verification token
 */
export const regenerateEmailToken = async (userId: number): Promise<string> => {
  const token = crypto.randomBytes(32).toString('hex')

  const sql = `
    UPDATE users
    SET email_verified_token = ?, updated_at = NOW()
    WHERE id = ?
  `

  await query(sql, [token, userId])
  return token
}

/**
 * Get safe user data (without sensitive fields)
 */
export const getSafeUser = (user: User): SafeUser => {
  return {
    id: user.id,
    full_name: user.full_name,
    email: user.email,
    phone: user.phone,
    is_active: user.is_active,
    email_verified_at: user.email_verified_at,
    newsletter_subscribed: user.newsletter_subscribed,
    receive_order_updates: user.receive_order_updates,
    receive_promotional_emails: user.receive_promotional_emails,
    created_at: user.created_at
  }
}
