import { Response } from 'express'
import { AuthRequest } from '../../types'
import {
  getAllBrands,
  getBrandById,
  createBrand,
  updateBrand,
  deleteBrand,
  brandSlugExists,
} from '../../models/brandModel'
import { generateSlug } from '../../utils/slug'
import { successResponse, errorResponse } from '../../utils/response'
import { logAdminActivity } from '../../models/adminModel'

/**
 * Get all brands
 * GET /api/admin/brands
 */
export const getBrands = async (
  _req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const brands = await getAllBrands()
    successResponse(res, brands)
  } catch (error) {
    console.error('Get brands error:', error)
    errorResponse(res, 'Failed to fetch brands', 500)
  }
}

/**
 * Get brand by ID
 * GET /api/admin/brands/:id
 */
export const getBrand = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const id = parseInt(req.params.id)

    if (isNaN(id)) {
      errorResponse(res, 'Invalid brand ID', 400)
      return
    }

    const brand = await getBrandById(id)

    if (!brand) {
      errorResponse(res, 'Brand not found', 404)
      return
    }

    successResponse(res, brand)
  } catch (error) {
    console.error('Get brand error:', error)
    errorResponse(res, 'Failed to fetch brand', 500)
  }
}

/**
 * Create new brand
 * POST /api/admin/brands
 */
export const createNewBrand = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const { name, description, logo, is_active, display_order } = req.body

    // Validation
    if (!name || name.trim().length === 0) {
      errorResponse(res, 'Brand name is required', 400)
      return
    }

    // Generate slug from name
    const slug = generateSlug(name)

    // Check if slug already exists
    const slugExists = await brandSlugExists(slug)
    if (slugExists) {
      errorResponse(res, 'Brand with this name already exists', 400)
      return
    }

    // Create brand
    const brandId = await createBrand({
      name: name.trim(),
      slug,
      description: description?.trim() || undefined,
      logo: logo?.trim() || undefined,
      is_active: is_active !== undefined ? is_active : true,
      display_order: display_order || 0,
    })

    // Log activity
    if (req.user) {
      await logAdminActivity(
        req.user.id,
        'brand_create',
        `Created brand: ${name}`
      )
    }

    const brand = await getBrandById(brandId)
    successResponse(res, brand, 'Brand created successfully', 201)
  } catch (error) {
    console.error('Create brand error:', error)
    errorResponse(res, 'Failed to create brand', 500)
  }
}

/**
 * Update brand
 * PUT /api/admin/brands/:id
 */
export const updateExistingBrand = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const id = parseInt(req.params.id)
    const { name, description, logo, is_active, display_order } = req.body

    if (isNaN(id)) {
      errorResponse(res, 'Invalid brand ID', 400)
      return
    }

    // Check if brand exists
    const existing = await getBrandById(id)
    if (!existing) {
      errorResponse(res, 'Brand not found', 404)
      return
    }

    // Prepare update data
    const updateData: any = {}

    if (name !== undefined && name.trim().length > 0) {
      updateData.name = name.trim()
      updateData.slug = generateSlug(name)

      // Check if new slug already exists (excluding current brand)
      const slugExists = await brandSlugExists(updateData.slug, id)
      if (slugExists) {
        errorResponse(res, 'Brand with this name already exists', 400)
        return
      }
    }

    if (description !== undefined) {
      updateData.description = description ? description.trim() || null : null
    }

    if (logo !== undefined) {
      updateData.logo = logo ? logo.trim() || null : null
    }

    if (is_active !== undefined) {
      updateData.is_active = is_active
    }

    if (display_order !== undefined) {
      updateData.display_order = display_order
    }

    // Update brand
    await updateBrand(id, updateData)

    // Log activity
    if (req.user) {
      await logAdminActivity(
        req.user.id,
        'brand_update',
        `Updated brand: ${updateData.name || existing.name}`
      )
    }

    const updated = await getBrandById(id)
    successResponse(res, updated, 'Brand updated successfully')
  } catch (error) {
    console.error('Update brand error:', error)
    errorResponse(res, 'Failed to update brand', 500)
  }
}

/**
 * Delete brand
 * DELETE /api/admin/brands/:id
 */
export const removeBrand = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const id = parseInt(req.params.id)

    if (isNaN(id)) {
      errorResponse(res, 'Invalid brand ID', 400)
      return
    }

    const brand = await getBrandById(id)
    if (!brand) {
      errorResponse(res, 'Brand not found', 404)
      return
    }

    // Soft delete
    await deleteBrand(id)

    // Log activity
    if (req.user) {
      await logAdminActivity(
        req.user.id,
        'brand_delete',
        `Deleted brand: ${brand.name}`
      )
    }

    successResponse(res, null, 'Brand deleted successfully')
  } catch (error) {
    console.error('Delete brand error:', error)
    errorResponse(res, 'Failed to delete brand', 500)
  }
}
