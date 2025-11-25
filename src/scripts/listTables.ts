import pool from '../config/database'

async function listTables() {
  const conn = await pool.getConnection()
  const [tables] = await conn.execute("SHOW TABLES")
  console.log('Tables:', (tables as any[]).map(t => Object.values(t)[0]))

  // Check if product_variant_attributes exists
  const tableNames = (tables as any[]).map(t => Object.values(t)[0] as string)
  if (tableNames.includes('product_variant_attributes')) {
    console.log('\nproduct_variant_attributes EXISTS')
    const [cols] = await conn.execute("DESCRIBE product_variant_attributes")
    console.log('Columns:', (cols as any[]).map(c => c.Field))
  } else if (tableNames.includes('product_attributes')) {
    console.log('\nproduct_attributes EXISTS')
    const [cols] = await conn.execute("DESCRIBE product_attributes")
    console.log('Columns:', (cols as any[]).map(c => c.Field))
  }

  // Check product_variants
  const [variants] = await conn.execute("SELECT id, product_id, is_active FROM product_variants LIMIT 5")
  console.log('\nProduct variants:', variants)

  conn.release()
  process.exit(0)
}
listTables()
