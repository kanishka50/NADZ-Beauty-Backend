import { Response, NextFunction } from 'express'
import jwt from 'jsonwebtoken'
import { AuthRequest } from '../types'

const JWT_SECRET = process.env.JWT_SECRET || 'your_jwt_secret'

export const authenticate = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const token = req.headers.authorization?.replace('Bearer ', '')

    if (!token) {
      res.status(401).json({
        success: false,
        error: 'Authentication required',
      })
      return
    }

    const decoded = jwt.verify(token, JWT_SECRET) as {
      id: number
      email: string
      role: 'admin' | 'customer'
    }

    req.user = decoded
    next()
  } catch (error) {
    res.status(401).json({
      success: false,
      error: 'Invalid or expired token',
    })
  }
}

export const isAdmin = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  if (!req.user || req.user.role !== 'admin') {
    res.status(403).json({
      success: false,
      error: 'Admin access required',
    })
    return
  }

  next()
}

export const isCustomer = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  if (!req.user || req.user.role !== 'customer') {
    res.status(403).json({
      success: false,
      error: 'Customer access required',
    })
    return
  }

  next()
}
