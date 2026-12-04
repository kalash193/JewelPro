import { Router } from 'express'
import { requireAuth } from '../../middleware/requireAuth.js'
import { requirePermission } from '../../middleware/requirePermission.js'
import { createProduct, listProducts } from './product.controller.js'

export const productsRouter = Router()

productsRouter.use(requireAuth)
productsRouter.get('/', requirePermission('products.read'), listProducts)
productsRouter.post('/', requirePermission('products.create'), createProduct)
