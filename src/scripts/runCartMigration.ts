import pool from '../config/database'
import fs from 'fs'
import path from 'path'

async function runMigration() {
  try {
    const migrationPath = path.join(__dirname, '../migrations/create_cart_tables.sql')
    const sql = fs.readFileSync(migrationPath, 'utf8')

    // Split by semicolon and filter empty statements
    const statements = sql.split(';').filter(s => s.trim())

    const connection = await pool.getConnection()

    for (const statement of statements) {
      if (statement.trim()) {
        await connection.execute(statement)
        console.log('Executed:', statement.substring(0, 50) + '...')
      }
    }

    connection.release()
    console.log('✅ Cart tables migration completed successfully!')
    process.exit(0)
  } catch (error) {
    console.error('❌ Migration failed:', error)
    process.exit(1)
  }
}

runMigration()
