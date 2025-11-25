import { Router } from 'express'
import {
  getAddresses,
  getAddress,
  getDefault,
  createAddressHandler,
  updateAddressHandler,
  deleteAddressHandler,
  setDefaultHandler
} from '../controllers/addressController'
import { authenticate } from '../middleware/auth'

const router = Router()

// All routes require authentication
router.get('/', authenticate, getAddresses)
router.get('/default', authenticate, getDefault)
router.get('/:id', authenticate, getAddress)
router.post('/', authenticate, createAddressHandler)
router.put('/:id', authenticate, updateAddressHandler)
router.delete('/:id', authenticate, deleteAddressHandler)
router.patch('/:id/default', authenticate, setDefaultHandler)

export default router
