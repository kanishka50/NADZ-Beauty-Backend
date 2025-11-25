import pool from '../config/database'

async function checkStructure() {
  try {
    const connection = await pool.getConnection()

    console.log('=== Users Table Structure ===')
    const [userCols] = await connection.execute('DESCRIBE users')
    console.log(userCols)

    console.log('\n=== Products Table Structure ===')
    const [productCols] = await connection.execute('DESCRIBE products')
    console.log(productCols)

    console.log('\n=== Product Variants Table Structure ===')
    const [variantCols] = await connection.execute('DESCRIBE product_variants')
    console.log(variantCols)

    connection.release()
    process.exit(0)
  } catch (error) {
    console.error('Error:', error)
    process.exit(1)
  }
}

checkStructure()
