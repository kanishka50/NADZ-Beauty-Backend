import { Response, NextFunction } from 'express'
import jwt from 'jsonwebtoken'
import { AuthRequest } from '../types'

const JWT_SECRET = process.env.JWT_SECRET || 'your_jwt_secret'

/**
 * Optional authentication middleware
 * Attaches user to request if valid token provided, but doesn't require it
 * Allows both authenticated users and guests to access the route
 */
export const optionalAuth = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const token = req.headers.authorization?.replace('Bearer ', '')

    if (token) {
      try {
        const decoded = jwt.verify(token, JWT_SECRET) as {
          id: number
          email: string
          role: 'admin' | 'customer'
        }
        req.user = decoded
      } catch {
        // Invalid token - continue as guest
        req.user = undefined
      }
    }

    next()
  } catch {
    // Continue as guest on any error
    next()
  }
}
