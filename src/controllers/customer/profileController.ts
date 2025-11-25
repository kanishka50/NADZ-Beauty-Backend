import { Request, Response } from 'express'
import bcrypt from 'bcrypt'
import { findUserById, updateUserProfile, updateUserPassword, getSafeUser } from '../../models/userModel'
import {
  getAddressesByUserId,
  getAddressById,
  createAddress,
  updateAddress,
  deleteAddress,
  setDefaultAddress,
  CreateAddressInput
} from '../../models/addressModel'
import { getOrdersByUserId } from '../../models/orderModel'

interface AuthRequest extends Request {
  user?: {
    id: number
    email: string
    role: string
  }
}

/**
 * Get customer profile
 */
export const getProfile = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id
    if (!userId) {
      res.status(401).json({ success: false, error: 'Unauthorized' })
      return
    }

    const user = await findUserById(userId)
    if (!user) {
      res.status(404).json({ success: false, error: 'User not found' })
      return
    }

    res.json({ success: true, data: getSafeUser(user) })
  } catch (error) {
    console.error('Error fetching profile:', error)
    res.status(500).json({ success: false, error: 'Failed to fetch profile' })
  }
}

/**
 * Update customer profile
 */
export const updateProfile = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id
    if (!userId) {
      res.status(401).json({ success: false, error: 'Unauthorized' })
      return
    }

    const {
      full_name,
      phone,
      newsletter_subscribed,
      receive_order_updates,
      receive_promotional_emails
    } = req.body

    // Validate full name
    if (full_name !== undefined && (typeof full_name !== 'string' || full_name.trim().length < 2)) {
      res.status(400).json({ success: false, error: 'Full name must be at least 2 characters' })
      return
    }

    // Validate phone (Sri Lankan format)
    if (phone !== undefined && phone !== null && phone !== '') {
      const phoneRegex = /^(\+94|0)?[0-9]{9,10}$/
      if (!phoneRegex.test(phone.replace(/\s/g, ''))) {
        res.status(400).json({ success: false, error: 'Invalid phone number format' })
        return
      }
    }

    const updateData: any = {}
    if (full_name !== undefined) updateData.full_name = full_name.trim()
    if (phone !== undefined) updateData.phone = phone || null
    if (newsletter_subscribed !== undefined) updateData.newsletter_subscribed = !!newsletter_subscribed
    if (receive_order_updates !== undefined) updateData.receive_order_updates = !!receive_order_updates
    if (receive_promotional_emails !== undefined) updateData.receive_promotional_emails = !!receive_promotional_emails

    await updateUserProfile(userId, updateData)

    // Fetch updated user
    const user = await findUserById(userId)
    res.json({
      success: true,
      message: 'Profile updated successfully',
      data: user ? getSafeUser(user) : null
    })
  } catch (error) {
    console.error('Error updating profile:', error)
    res.status(500).json({ success: false, error: 'Failed to update profile' })
  }
}

/**
 * Change password
 */
export const changePassword = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id
    if (!userId) {
      res.status(401).json({ success: false, error: 'Unauthorized' })
      return
    }

    const { current_password, new_password, confirm_password } = req.body

    // Validate inputs
    if (!current_password || !new_password || !confirm_password) {
      res.status(400).json({ success: false, error: 'All password fields are required' })
      return
    }

    if (new_password !== confirm_password) {
      res.status(400).json({ success: false, error: 'New passwords do not match' })
      return
    }

    if (new_password.length < 8) {
      res.status(400).json({ success: false, error: 'New password must be at least 8 characters' })
      return
    }

    // Check password strength
    const hasUppercase = /[A-Z]/.test(new_password)
    const hasLowercase = /[a-z]/.test(new_password)
    const hasNumber = /[0-9]/.test(new_password)
    if (!hasUppercase || !hasLowercase || !hasNumber) {
      res.status(400).json({
        success: false,
        error: 'Password must contain at least one uppercase letter, one lowercase letter, and one number'
      })
      return
    }

    // Get user and verify current password
    const user = await findUserById(userId)
    if (!user) {
      res.status(404).json({ success: false, error: 'User not found' })
      return
    }

    const isValidPassword = await bcrypt.compare(current_password, user.password)
    if (!isValidPassword) {
      res.status(400).json({ success: false, error: 'Current password is incorrect' })
      return
    }

    // Hash and update new password
    const hashedPassword = await bcrypt.hash(new_password, 12)
    await updateUserPassword(userId, hashedPassword)

    res.json({ success: true, message: 'Password changed successfully' })
  } catch (error) {
    console.error('Error changing password:', error)
    res.status(500).json({ success: false, error: 'Failed to change password' })
  }
}

/**
 * Get customer addresses
 */
export const getAddresses = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id
    if (!userId) {
      res.status(401).json({ success: false, error: 'Unauthorized' })
      return
    }

    const addresses = await getAddressesByUserId(userId)
    res.json({ success: true, data: addresses })
  } catch (error) {
    console.error('Error fetching addresses:', error)
    res.status(500).json({ success: false, error: 'Failed to fetch addresses' })
  }
}

/**
 * Get single address
 */
export const getAddress = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id
    const addressId = Number(req.params.id)

    if (!userId) {
      res.status(401).json({ success: false, error: 'Unauthorized' })
      return
    }

    if (!addressId) {
      res.status(400).json({ success: false, error: 'Invalid address ID' })
      return
    }

    const address = await getAddressById(addressId, userId)
    if (!address) {
      res.status(404).json({ success: false, error: 'Address not found' })
      return
    }

    res.json({ success: true, data: address })
  } catch (error) {
    console.error('Error fetching address:', error)
    res.status(500).json({ success: false, error: 'Failed to fetch address' })
  }
}

/**
 * Add new address
 */
export const addAddress = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id
    if (!userId) {
      res.status(401).json({ success: false, error: 'Unauthorized' })
      return
    }

    const {
      address_type,
      full_name,
      phone,
      address_line1,
      address_line2,
      city,
      state,
      postal_code,
      country,
      is_default
    } = req.body

    // Validate required fields
    if (!full_name || !phone || !address_line1 || !city || !state || !postal_code) {
      res.status(400).json({ success: false, error: 'Required fields are missing' })
      return
    }

    const addressData: CreateAddressInput = {
      user_id: userId,
      address_type: address_type || 'shipping',
      full_name: full_name.trim(),
      phone,
      address_line1: address_line1.trim(),
      address_line2: address_line2?.trim() || undefined,
      city: city.trim(),
      state: state.trim(),
      postal_code: postal_code.trim(),
      country: country || 'Sri Lanka',
      is_default: !!is_default
    }

    const addressId = await createAddress(addressData)
    const address = await getAddressById(addressId, userId)

    res.status(201).json({
      success: true,
      message: 'Address added successfully',
      data: address
    })
  } catch (error) {
    console.error('Error adding address:', error)
    res.status(500).json({ success: false, error: 'Failed to add address' })
  }
}

/**
 * Update address
 */
export const editAddress = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id
    const addressId = Number(req.params.id)

    if (!userId) {
      res.status(401).json({ success: false, error: 'Unauthorized' })
      return
    }

    if (!addressId) {
      res.status(400).json({ success: false, error: 'Invalid address ID' })
      return
    }

    // Check if address exists and belongs to user
    const existingAddress = await getAddressById(addressId, userId)
    if (!existingAddress) {
      res.status(404).json({ success: false, error: 'Address not found' })
      return
    }

    const {
      address_type,
      full_name,
      phone,
      address_line1,
      address_line2,
      city,
      state,
      postal_code,
      country,
      is_default
    } = req.body

    const updateData: Partial<CreateAddressInput> = {}
    if (address_type !== undefined) updateData.address_type = address_type
    if (full_name !== undefined) updateData.full_name = full_name.trim()
    if (phone !== undefined) updateData.phone = phone
    if (address_line1 !== undefined) updateData.address_line1 = address_line1.trim()
    if (address_line2 !== undefined) updateData.address_line2 = address_line2?.trim() || undefined
    if (city !== undefined) updateData.city = city.trim()
    if (state !== undefined) updateData.state = state.trim()
    if (postal_code !== undefined) updateData.postal_code = postal_code.trim()
    if (country !== undefined) updateData.country = country

    const updated = await updateAddress(addressId, userId, updateData)
    if (!updated) {
      res.status(500).json({ success: false, error: 'Failed to update address' })
      return
    }

    // Handle default address separately if specified
    if (is_default === true) {
      await setDefaultAddress(addressId, userId)
    }

    const address = await getAddressById(addressId, userId)
    res.json({
      success: true,
      message: 'Address updated successfully',
      data: address
    })
  } catch (error) {
    console.error('Error updating address:', error)
    res.status(500).json({ success: false, error: 'Failed to update address' })
  }
}

/**
 * Delete address
 */
export const removeAddress = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id
    const addressId = Number(req.params.id)

    if (!userId) {
      res.status(401).json({ success: false, error: 'Unauthorized' })
      return
    }

    if (!addressId) {
      res.status(400).json({ success: false, error: 'Invalid address ID' })
      return
    }

    // Check if address exists and belongs to user
    const existingAddress = await getAddressById(addressId, userId)
    if (!existingAddress) {
      res.status(404).json({ success: false, error: 'Address not found' })
      return
    }

    const deleted = await deleteAddress(addressId, userId)
    if (!deleted) {
      res.status(500).json({ success: false, error: 'Failed to delete address' })
      return
    }

    res.json({ success: true, message: 'Address deleted successfully' })
  } catch (error) {
    console.error('Error deleting address:', error)
    res.status(500).json({ success: false, error: 'Failed to delete address' })
  }
}

/**
 * Set address as default
 */
export const setAddressAsDefault = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id
    const addressId = Number(req.params.id)

    if (!userId) {
      res.status(401).json({ success: false, error: 'Unauthorized' })
      return
    }

    if (!addressId) {
      res.status(400).json({ success: false, error: 'Invalid address ID' })
      return
    }

    // Check if address exists and belongs to user
    const existingAddress = await getAddressById(addressId, userId)
    if (!existingAddress) {
      res.status(404).json({ success: false, error: 'Address not found' })
      return
    }

    await setDefaultAddress(addressId, userId)

    res.json({ success: true, message: 'Default address updated' })
  } catch (error) {
    console.error('Error setting default address:', error)
    res.status(500).json({ success: false, error: 'Failed to set default address' })
  }
}

/**
 * Get customer orders
 */
export const getOrders = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id
    if (!userId) {
      res.status(401).json({ success: false, error: 'Unauthorized' })
      return
    }

    const page = Number(req.query.page) || 1
    const limit = Number(req.query.limit) || 10

    const { orders, total } = await getOrdersByUserId(userId, page, limit)

    res.json({
      success: true,
      data: {
        orders,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit)
        }
      }
    })
  } catch (error) {
    console.error('Error fetching orders:', error)
    res.status(500).json({ success: false, error: 'Failed to fetch orders' })
  }
}
