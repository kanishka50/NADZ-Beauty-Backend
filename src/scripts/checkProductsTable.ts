import pool from '../config/database'

async function check() {
  const conn = await pool.getConnection()
  const [rows] = await conn.execute("DESCRIBE products")
  console.log('Products id:', (rows as any[])[0])
  const [rows2] = await conn.execute("DESCRIBE product_variants")
  console.log('Variants id:', (rows2 as any[])[0])
  conn.release()
  process.exit(0)
}
check()
