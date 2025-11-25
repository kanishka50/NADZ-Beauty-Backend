import mysql from 'mysql2/promise'
import dotenv from 'dotenv'

dotenv.config()

export interface DatabaseConfig {
  host: string
  port: number
  user: string
  password: string
  database: string
  waitForConnections: boolean
  connectionLimit: number
  queueLimit: number
}

const dbConfig: DatabaseConfig = {
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '3306'),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'nadz_beauty_db',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
}

// Create connection pool
const pool = mysql.createPool(dbConfig)

// Test database connection
export const testConnection = async (): Promise<void> => {
  try {
    const connection = await pool.getConnection()
    const [rows] = await connection.execute('SELECT DATABASE() as db')
    const currentDb = (rows as any)[0].db
    console.log('✅ Database connected successfully')
    console.log(`📊 Connected to database: ${currentDb}`)

    // Log table structure for debugging
    const [columns] = await connection.execute('SHOW COLUMNS FROM product_variants')
    console.log('📋 product_variants columns:', (columns as any[]).map(c => c.Field).join(', '))

    connection.release()
  } catch (error) {
    console.error('❌ Database connection failed:', error)
    process.exit(1)
  }
}

// Execute query helper (prepared statement)
export const query = async <T = any>(
  sql: string,
  params?: any[]
): Promise<T> => {
  try {
    const [rows] = await pool.execute(sql, params)
    return rows as T
  } catch (error) {
    console.error('Database query error:', error)
    throw error
  }
}

// Execute raw query helper (non-prepared statement, use for LIMIT/OFFSET queries)
export const rawQuery = async <T = any>(
  sql: string,
  params?: any[]
): Promise<T> => {
  try {
    const [rows] = await pool.query(sql, params)
    return rows as T
  } catch (error) {
    console.error('Database raw query error:', error)
    throw error
  }
}

// Execute stored procedure helper
export const callProcedure = async <T = any>(
  procedureName: string,
  params?: any[]
): Promise<T> => {
  try {
    const placeholders = params ? params.map(() => '?').join(',') : ''
    const sql = `CALL ${procedureName}(${placeholders})`
    const [rows] = await pool.execute(sql, params)
    return rows as T
  } catch (error) {
    console.error('Stored procedure execution error:', error)
    throw error
  }
}

// Transaction helper
export const transaction = async <T>(
  callback: (connection: mysql.PoolConnection) => Promise<T>
): Promise<T> => {
  const connection = await pool.getConnection()
  await connection.beginTransaction()

  try {
    const result = await callback(connection)
    await connection.commit()
    return result
  } catch (error) {
    await connection.rollback()
    throw error
  } finally {
    connection.release()
  }
}

export default pool
