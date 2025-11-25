/**
 * Password validation utility
 * Requirements from NADZ_Beauty_Requirements_Documentation.md:
 * - Minimum 8 characters
 * - At least one uppercase OR lowercase letter
 * - Must include numbers
 * - Must include one special symbol (!@#$%^&*)
 */

export interface PasswordValidationResult {
  isValid: boolean
  errors: string[]
}

/**
 * Validate password strength
 */
export const validatePassword = (password: string): PasswordValidationResult => {
  const errors: string[] = []

  // Minimum 8 characters
  if (password.length < 8) {
    errors.push('Password must be at least 8 characters long')
  }

  // At least one letter (uppercase or lowercase)
  if (!/[a-zA-Z]/.test(password)) {
    errors.push('Password must contain at least one letter')
  }

  // Must include at least one number
  if (!/\d/.test(password)) {
    errors.push('Password must contain at least one number')
  }

  // Must include at least one special character
  if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password)) {
    errors.push('Password must contain at least one special character (!@#$%^&* etc.)')
  }

  return {
    isValid: errors.length === 0,
    errors
  }
}

/**
 * Validate email format
 */
export const validateEmail = (email: string): boolean => {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  return emailRegex.test(email)
}

/**
 * Validate phone number (Sri Lanka format)
 * Accepts: +94xxxxxxxxx, 94xxxxxxxxx, 0xxxxxxxxx
 */
export const validatePhone = (phone: string): boolean => {
  // Remove spaces and dashes
  const cleanPhone = phone.replace(/[\s-]/g, '')

  // Sri Lanka phone patterns
  const patterns = [
    /^\+94\d{9}$/,      // +94xxxxxxxxx
    /^94\d{9}$/,        // 94xxxxxxxxx
    /^0\d{9}$/          // 0xxxxxxxxx
  ]

  return patterns.some(pattern => pattern.test(cleanPhone))
}

/**
 * Sanitize string input (basic XSS prevention)
 */
export const sanitizeString = (input: string): string => {
  return input
    .trim()
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;')
}

/**
 * Validate full name
 */
export const validateFullName = (name: string): { isValid: boolean; error?: string } => {
  const trimmedName = name.trim()

  if (trimmedName.length < 2) {
    return { isValid: false, error: 'Name must be at least 2 characters long' }
  }

  if (trimmedName.length > 255) {
    return { isValid: false, error: 'Name must be less than 255 characters' }
  }

  // Only letters, spaces, hyphens, and apostrophes
  if (!/^[a-zA-Z\s\-']+$/.test(trimmedName)) {
    return { isValid: false, error: 'Name can only contain letters, spaces, hyphens, and apostrophes' }
  }

  return { isValid: true }
}
