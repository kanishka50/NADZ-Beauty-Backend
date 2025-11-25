import { Request } from 'express'
import { RowDataPacket as MysqlRowDataPacket, OkPacket as MysqlOkPacket } from 'mysql2'

// Extend Express Request type with user
export interface AuthRequest extends Request {
  user?: {
    id: number
    email: string
    role: 'admin' | 'customer'
  }
}

// API Response types
export interface ApiResponse<T = any> {
  success: boolean
  message?: string
  data?: T
  error?: string
}

export interface PaginatedResponse<T> {
  success: boolean
  data: T[]
  pagination: {
    page: number
    limit: number
    total: number
    totalPages: number
  }
}

// Database result types
export interface RowDataPacket extends MysqlRowDataPacket {}
export interface OkPacket extends MysqlOkPacket {}

// User types (updated for Sri Lanka-only focus - no country field)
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

// Product types (prices and stock are now managed at variant level)
export interface Product {
  id: number
  name: string
  slug: string
  sku: string
  description: string
  short_description?: string
  // Price and stock fields removed - now aggregated from variants:
  // - min_price, max_price (from ProductWithDetails)
  // - total_stock (from ProductWithDetails)
  is_active: boolean
  is_featured: boolean
  is_new_arrival: boolean
  is_special_offer: boolean
  brand_id: number
  category_id: number
  views_count: number
  created_at: Date
  updated_at: Date
  deleted_at?: Date
}

// Product with aggregated variant data
export interface ProductWithVariantData extends Product {
  min_price?: number    // Lowest variant price
  max_price?: number    // Highest variant price
  total_stock?: number  // Sum of all variant stock
  variant_count?: number
  brand_name?: string
  category_name?: string
}

// Order types
export interface Order {
  id: number
  order_number: string
  user_id: number
  order_status: OrderStatus
  payment_status: PaymentStatus
  payment_method: string
  subtotal: number
  shipping_cost: number
  discount_amount: number
  grand_total: number
  display_currency: string
  payment_currency: string
  exchange_rate_used: number
  grand_total_sgd: number
  stripe_payment_intent_id?: string
  shipping_address_id: number
  billing_address_id: number
  order_notes?: string
  created_at: Date
  updated_at: Date
}

export type OrderStatus =
  | 'pending'
  | 'processing'
  | 'shipped'
  | 'delivered'
  | 'cancelled'
  | 'refunded'

export type PaymentStatus = 'pending' | 'completed' | 'failed' | 'refunded'

// Currency conversion
export interface CurrencySettings {
  base_currency_code: string
  base_currency_symbol: string
  payment_currency_code: string
  payment_currency_symbol: string
  lkr_to_sgd_rate: number
  sgd_to_lkr_rate: number
  exchange_rate_updated_at: Date
}

declare module 'mysql2/promise' {
  interface RowDataPacket {}
  interface OkPacket {}
}
