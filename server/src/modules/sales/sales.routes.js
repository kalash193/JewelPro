import { Router } from 'express'
import { requireAuth } from '../../middleware/requireAuth.js'
import { requirePermission } from '../../middleware/requirePermission.js'
import { createSale, listSales } from './sales.controller.js'

export const salesRouter = Router()

salesRouter.use(requireAuth)
salesRouter.get('/', requirePermission('sales.read'), listSales)
salesRouter.post('/', requirePermission('sales.create'), createSale)
