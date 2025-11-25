import { Response } from 'express'
import { AuthRequest } from '../../types'
import {
  getAllCategories,
  getCategoryById,
  createCategory,
  updateCategory,
  deleteCategory,
  getParentCategories,
  categorySlugExists,
} from '../../models/categoryModel'
import { generateSlug } from '../../utils/slug'
import { successResponse, errorResponse } from '../../utils/response'
import { logAdminActivity } from '../../models/adminModel'

/**
 * Get all categories
 * GET /api/admin/categories
 */
export const getCategories = async (
  _req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const categories = await getAllCategories()
    successResponse(res, categories)
  } catch (error) {
    console.error('Get categories error:', error)
    errorResponse(res, 'Failed to fetch categories', 500)
  }
}

/**
 * Get parent categories only
 * GET /api/admin/categories/parents
 */
export const getParents = async (
  _req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const categories = await getParentCategories()
    successResponse(res, categories)
  } catch (error) {
    console.error('Get parent categories error:', error)
    errorResponse(res, 'Failed to fetch parent categories', 500)
  }
}

/**
 * Get category by ID
 * GET /api/admin/categories/:id
 */
export const getCategory = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const id = parseInt(req.params.id)

    if (isNaN(id)) {
      errorResponse(res, 'Invalid category ID', 400)
      return
    }

    const category = await getCategoryById(id)

    if (!category) {
      errorResponse(res, 'Category not found', 404)
      return
    }

    successResponse(res, category)
  } catch (error) {
    console.error('Get category error:', error)
    errorResponse(res, 'Failed to fetch category', 500)
  }
}

/**
 * Create new category
 * POST /api/admin/categories
 */
export const createNewCategory = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const { name, description, parent_id, is_active, display_order } = req.body

    // Validation
    if (!name || name.trim().length === 0) {
      errorResponse(res, 'Category name is required', 400)
      return
    }

    // Generate slug from name
    const slug = generateSlug(name)

    // Check if slug already exists
    const slugExists = await categorySlugExists(slug)
    if (slugExists) {
      errorResponse(res, 'Category with this name already exists', 400)
      return
    }

    // Create category
    const categoryId = await createCategory({
      name: name.trim(),
      slug,
      description: description?.trim() || undefined,
      parent_id: parent_id || undefined,
      is_active: is_active !== undefined ? is_active : true,
      display_order: display_order || 0,
    })

    // Log activity
    if (req.user) {
      await logAdminActivity(
        req.user.id,
        'category_create',
        `Created category: ${name}`
      )
    }

    const category = await getCategoryById(categoryId)
    successResponse(res, category, 'Category created successfully', 201)
  } catch (error) {
    console.error('Create category error:', error)
    errorResponse(res, 'Failed to create category', 500)
  }
}

/**
 * Update category
 * PUT /api/admin/categories/:id
 */
export const updateExistingCategory = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const id = parseInt(req.params.id)
    const { name, description, parent_id, is_active, display_order } = req.body

    if (isNaN(id)) {
      errorResponse(res, 'Invalid category ID', 400)
      return
    }

    // Check if category exists
    const existing = await getCategoryById(id)
    if (!existing) {
      errorResponse(res, 'Category not found', 404)
      return
    }

    // Prepare update data
    const updateData: any = {}

    if (name !== undefined && name.trim().length > 0) {
      updateData.name = name.trim()
      updateData.slug = generateSlug(name)

      // Check if new slug already exists (excluding current category)
      const slugExists = await categorySlugExists(updateData.slug, id)
      if (slugExists) {
        errorResponse(res, 'Category with this name already exists', 400)
        return
      }
    }

    if (description !== undefined) {
      updateData.description = description.trim() || null
    }

    if (parent_id !== undefined) {
      // Prevent category from being its own parent
      if (parent_id === id) {
        errorResponse(res, 'Category cannot be its own parent', 400)
        return
      }
      updateData.parent_id = parent_id || null
    }

    if (is_active !== undefined) {
      updateData.is_active = is_active
    }

    if (display_order !== undefined) {
      updateData.display_order = display_order
    }

    // Update category
    await updateCategory(id, updateData)

    // Log activity
    if (req.user) {
      await logAdminActivity(
        req.user.id,
        'category_update',
        `Updated category: ${updateData.name || existing.name}`
      )
    }

    const updated = await getCategoryById(id)
    successResponse(res, updated, 'Category updated successfully')
  } catch (error) {
    console.error('Update category error:', error)
    errorResponse(res, 'Failed to update category', 500)
  }
}

/**
 * Delete category
 * DELETE /api/admin/categories/:id
 */
export const removeCategory = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const id = parseInt(req.params.id)

    if (isNaN(id)) {
      errorResponse(res, 'Invalid category ID', 400)
      return
    }

    const category = await getCategoryById(id)
    if (!category) {
      errorResponse(res, 'Category not found', 404)
      return
    }

    // Soft delete
    await deleteCategory(id)

    // Log activity
    if (req.user) {
      await logAdminActivity(
        req.user.id,
        'category_delete',
        `Deleted category: ${category.name}`
      )
    }

    successResponse(res, null, 'Category deleted successfully')
  } catch (error) {
    console.error('Delete category error:', error)
    errorResponse(res, 'Failed to delete category', 500)
  }
}
