import { Router } from 'express'
import { requireAuth } from '../../middleware/requireAuth.js'
import { dashboardSummary, listCustomers, listInventory, listPurchases, listSuppliers, recordStockMovement } from './erp.controller.js'

export const erpRouter = Router()

erpRouter.use(requireAuth)
erpRouter.get('/customers', listCustomers)
erpRouter.get('/suppliers', listSuppliers)
erpRouter.get('/inventory', listInventory)
erpRouter.post('/inventory/movements', recordStockMovement)
erpRouter.get('/purchases', listPurchases)
erpRouter.get('/dashboard', dashboardSummary)
