import bcrypt from 'bcrypt'
import pool from '../src/config/database'

/**
 * Script to create/update the default admin user
 * Password: Admin@123456 (change immediately after first login!)
 */
async function createAdmin() {
  try {
    const email = 'admin@nadzbeauty.com'
    const password = 'Admin@123456'
    const name = 'Administrator'

    // Hash password with bcrypt
    const hashedPassword = await bcrypt.hash(password, 10)

    // Check if admin exists
    const [rows]: any = await pool.query(
      'SELECT id FROM admins WHERE email = ?',
      [email]
    )

    if (rows.length > 0) {
      // Update existing admin
      await pool.query(
        'UPDATE admins SET password = ?, is_active = TRUE WHERE email = ?',
        [hashedPassword, email]
      )
      console.log('✅ Admin password updated successfully')
    } else {
      // Create new admin
      await pool.query(
        'INSERT INTO admins (name, email, password, is_active) VALUES (?, ?, ?, TRUE)',
        [name, email, hashedPassword]
      )
      console.log('✅ Admin created successfully')
    }

    console.log('\n📧 Email:', email)
    console.log('🔑 Password:', password)
    console.log('\n⚠️  IMPORTANT: Change this password after first login!\n')

    process.exit(0)
  } catch (error) {
    console.error('❌ Error creating admin:', error)
    process.exit(1)
  }
}

createAdmin()
