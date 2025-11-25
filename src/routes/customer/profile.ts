import { Router } from 'express'
import { authenticate, isCustomer } from '../../middleware/auth'
import * as profileController from '../../controllers/customer/profileController'

const router = Router()

// All customer routes require authentication
router.use(authenticate, isCustomer)

// Profile routes
router.get('/', profileController.getProfile)
router.put('/', profileController.updateProfile)
router.post('/change-password', profileController.changePassword)

// Address routes
router.get('/addresses', profileController.getAddresses)
router.get('/addresses/:id', profileController.getAddress)
router.post('/addresses', profileController.addAddress)
router.put('/addresses/:id', profileController.editAddress)
router.delete('/addresses/:id', profileController.removeAddress)
router.patch('/addresses/:id/default', profileController.setAddressAsDefault)

// Order history
router.get('/orders', profileController.getOrders)

export default router
