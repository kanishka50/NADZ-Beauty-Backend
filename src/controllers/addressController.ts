import { Response } from 'express'
import { AuthRequest } from '../types'
import {
  createAddress,
  getAddressesByUserId,
  getAddressById,
  updateAddress,
  deleteAddress,
  setDefaultAddress,
  getDefaultAddress
} from '../models/addressModel'

/**
 * Get all addresses for the authenticated user
 * GET /api/addresses
 */
export const getAddresses = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id

    if (!userId) {
      res.status(401).json({ success: false, error: 'Authentication required' })
      return
    }

    const addresses = await getAddressesByUserId(userId)

    res.status(200).json({
      success: true,
      data: { addresses }
    })
  } catch (error) {
    console.error('Error getting addresses:', error)
    res.status(500).json({ success: false, error: 'Failed to get addresses' })
  }
}

/**
 * Get a single address
 * GET /api/addresses/:id
 */
export const getAddress = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id
    const { id } = req.params

    if (!userId) {
      res.status(401).json({ success: false, error: 'Authentication required' })
      return
    }

    const address = await getAddressById(parseInt(id), userId)

    if (!address) {
      res.status(404).json({ success: false, error: 'Address not found' })
      return
    }

    res.status(200).json({
      success: true,
      data: { address }
    })
  } catch (error) {
    console.error('Error getting address:', error)
    res.status(500).json({ success: false, error: 'Failed to get address' })
  }
}

/**
 * Get default address
 * GET /api/addresses/default
 */
export const getDefault = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id
    const addressType = (req.query.type as string) || 'shipping'

    if (!userId) {
      res.status(401).json({ success: false, error: 'Authentication required' })
      return
    }

    const address = await getDefaultAddress(userId, addressType)

    res.status(200).json({
      success: true,
      data: { address }
    })
  } catch (error) {
    console.error('Error getting default address:', error)
    res.status(500).json({ success: false, error: 'Failed to get default address' })
  }
}

/**
 * Create a new address
 * POST /api/addresses
 */
export const createAddressHandler = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id

    if (!userId) {
      res.status(401).json({ success: false, error: 'Authentication required' })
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
      res.status(400).json({
        success: false,
        error: 'Missing required fields: full_name, phone, address_line1, city, state, postal_code'
      })
      return
    }

    const addressId = await createAddress({
      user_id: userId,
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
    })

    const address = await getAddressById(addressId, userId)

    res.status(201).json({
      success: true,
      message: 'Address created successfully',
      data: { address }
    })
  } catch (error) {
    console.error('Error creating address:', error)
    res.status(500).json({ success: false, error: 'Failed to create address' })
  }
}

/**
 * Update an address
 * PUT /api/addresses/:id
 */
export const updateAddressHandler = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id
    const { id } = req.params

    if (!userId) {
      res.status(401).json({ success: false, error: 'Authentication required' })
      return
    }

    // Check if address exists and belongs to user
    const existingAddress = await getAddressById(parseInt(id), userId)
    if (!existingAddress) {
      res.status(404).json({ success: false, error: 'Address not found' })
      return
    }

    const updated = await updateAddress(parseInt(id), userId, req.body)

    if (!updated) {
      res.status(400).json({ success: false, error: 'No changes made' })
      return
    }

    const address = await getAddressById(parseInt(id), userId)

    res.status(200).json({
      success: true,
      message: 'Address updated successfully',
      data: { address }
    })
  } catch (error) {
    console.error('Error updating address:', error)
    res.status(500).json({ success: false, error: 'Failed to update address' })
  }
}

/**
 * Delete an address
 * DELETE /api/addresses/:id
 */
export const deleteAddressHandler = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id
    const { id } = req.params

    if (!userId) {
      res.status(401).json({ success: false, error: 'Authentication required' })
      return
    }

    const deleted = await deleteAddress(parseInt(id), userId)

    if (!deleted) {
      res.status(404).json({ success: false, error: 'Address not found' })
      return
    }

    res.status(200).json({
      success: true,
      message: 'Address deleted successfully'
    })
  } catch (error) {
    console.error('Error deleting address:', error)
    res.status(500).json({ success: false, error: 'Failed to delete address' })
  }
}

/**
 * Set address as default
 * PATCH /api/addresses/:id/default
 */
export const setDefaultHandler = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id
    const { id } = req.params

    if (!userId) {
      res.status(401).json({ success: false, error: 'Authentication required' })
      return
    }

    const updated = await setDefaultAddress(parseInt(id), userId)

    if (!updated) {
      res.status(404).json({ success: false, error: 'Address not found' })
      return
    }

    res.status(200).json({
      success: true,
      message: 'Default address updated'
    })
  } catch (error) {
    console.error('Error setting default address:', error)
    res.status(500).json({ success: false, error: 'Failed to set default address' })
  }
}
