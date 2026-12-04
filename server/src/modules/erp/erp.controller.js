import mongoose from 'mongoose'
import { z } from 'zod'
import { InventoryBalance, StockMovement } from '../../models/inventory.model.js'
import { Product } from '../../models/product.model.js'
import { Customer } from '../../models/customer.model.js'
import { Supplier } from '../../models/supplier.model.js'
import { Purchase } from '../../models/purchase.model.js'
import { Sale } from '../../models/sales.model.js'

const pageQuery = z.object({ page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(50).default(20) })

async function pagedList({ request, response, model, permission, select, filter = {} }) {
  if (!request.auth.permissions.includes(permission)) {
    return response.status(403).json({ error: { code: 'FORBIDDEN', message: 'You do not have permission to view this information.' } })
  }

  const parsed = pageQuery.safeParse(request.query)
  if (!parsed.success) return response.status(400).json({ error: { code: 'INVALID_QUERY', message: 'Page and limit must be positive numbers.' } })
  const { page, limit } = parsed.data
  const criteria = { businessId: request.auth.businessId, ...filter }
  const [items, total] = await Promise.all([
    model.find(criteria).select(select).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    model.countDocuments(criteria),
  ])

  return response.json({ data: items.map(item => ({ ...item, id: item._id.toString(), _id: undefined })), meta: { page, limit, total, pages: Math.ceil(total / limit) } })
}

export function listCustomers(request, response) {
  return pagedList({ request, response, model: Customer, permission: 'customers.read', select: 'name email phone createdAt updatedAt' })
}

export function listSuppliers(request, response) {
  return pagedList({ request, response, model: Supplier, permission: 'suppliers.read', select: 'name email phone address createdAt updatedAt' })
}

export function listPurchases(request, response) {
  return pagedList({ request, response, model: Purchase, permission: 'purchases.read', select: 'orderNo supplierId totalCents status receivedAt createdAt' })
}

export async function listInventory(request, response) {
  if (!request.auth.permissions.includes('inventory.read')) {
    return response.status(403).json({ error: { code: 'FORBIDDEN', message: 'You do not have permission to view inventory.' } })
  }
  const parsed = pageQuery.safeParse(request.query)
  if (!parsed.success) return response.status(400).json({ error: { code: 'INVALID_QUERY', message: 'Page and limit must be positive numbers.' } })
  const { page, limit } = parsed.data
  const filter = { businessId: request.auth.businessId, branchId: { $in: request.auth.branchIds } }
  const [rows, total] = await Promise.all([
    InventoryBalance.find(filter).select('productId branchId availableQty reservedQty updatedAt').populate({ path: 'productId', select: 'sku name category purity sellingPriceCents status', match: { status: 'active', businessId: request.auth.businessId } }).sort({ updatedAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    InventoryBalance.countDocuments(filter),
  ])
  const data = rows.filter(row => row.productId).map(row => ({ id: row._id.toString(), product: row.productId, branchId: row.branchId, availableQty: row.availableQty, reservedQty: row.reservedQty, updatedAt: row.updatedAt }))
  response.json({ data, meta: { page, limit, total, pages: Math.ceil(total / limit) } })
}

const movementSchema = z.object({
  productId: z.string().regex(/^[a-f\d]{24}$/i),
  branchId: z.string().min(1).max(100).optional(),
  direction: z.enum(['add', 'remove']),
  quantity: z.number().int().min(1).max(10_000),
  reason: z.string().trim().min(3).max(300),
})

export async function recordStockMovement(request, response) {
  if (!request.auth.permissions.includes('inventory.adjust')) {
    return response.status(403).json({ error: { code: 'FORBIDDEN', message: 'You do not have permission to adjust stock.' } })
  }
  const parsed = movementSchema.safeParse(request.body)
  if (!parsed.success) return response.status(400).json({ error: { code: 'INVALID_MOVEMENT', message: parsed.error.issues[0]?.message ?? 'Check the stock movement.' } })

  const branchId = parsed.data.branchId ?? request.auth.branchIds[0]
  if (!branchId || !request.auth.branchIds.includes(branchId)) {
    return response.status(403).json({ error: { code: 'BRANCH_FORBIDDEN', message: 'You do not have access to this branch.' } })
  }

  const productId = new mongoose.Types.ObjectId(parsed.data.productId)
  const product = await Product.exists({ _id: productId, businessId: request.auth.businessId, status: 'active' })
  if (!product) return response.status(404).json({ error: { code: 'PRODUCT_NOT_FOUND', message: 'Product not found.' } })

  const session = await mongoose.startSession()
  let movement
  try {
    await session.withTransaction(async () => {
      const increment = parsed.data.direction === 'add' ? parsed.data.quantity : -parsed.data.quantity
      let balance
      if (increment > 0) {
        balance = await InventoryBalance.findOneAndUpdate(
          { businessId: request.auth.businessId, productId, branchId },
          { $inc: { availableQty: increment } },
          { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true, session },
        )
      } else {
        balance = await InventoryBalance.findOneAndUpdate(
          { businessId: request.auth.businessId, productId, branchId, availableQty: { $gte: Math.abs(increment) } },
          { $inc: { availableQty: increment } },
          { returnDocument: 'after', session },
        )
        if (!balance) {
          const error = new Error('The available stock is lower than the requested adjustment.')
          error.status = 409
          error.code = 'INSUFFICIENT_STOCK'
          throw error
        }
      }

      const [created] = await StockMovement.create([{
        businessId: request.auth.businessId,
        branchId,
        productId,
        actorId: request.auth._id.toString(),
        type: increment > 0 ? 'receipt' : 'adjustment',
        quantity: parsed.data.quantity,
        reason: parsed.data.reason,
      }], { session })
      movement = { id: created._id.toString(), availableQty: balance.availableQty }
    })
  } catch (error) {
    if (error.status) return response.status(error.status).json({ error: { code: error.code, message: error.message } })
    throw error
  } finally {
    await session.endSession()
  }

  return response.status(201).json({ data: movement })
}

export async function dashboardSummary(request, response) {
  if (!request.auth.permissions.includes('reports.read')) {
    return response.status(403).json({ error: { code: 'FORBIDDEN', message: 'You do not have permission to view reports.' } })
  }
  const now = new Date()
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
  const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
  const businessId = request.auth.businessId
  const branchFilter = { businessId, branchId: { $in: request.auth.branchIds } }
  const [productCount, customerCount, lowStockCount, sales] = await Promise.all([
    Product.countDocuments({ businessId, status: 'active' }),
    Customer.countDocuments({ businessId }),
    InventoryBalance.countDocuments({ ...branchFilter, availableQty: { $lte: 3 } }),
    Sale.aggregate([
      { $match: { ...branchFilter, createdAt: { $gte: month }, status: { $in: ['paid', 'part_paid'] } } },
      { $group: { _id: null, monthRevenueCents: { $sum: '$totalCents' }, monthSales: { $sum: 1 }, todayRevenueCents: { $sum: { $cond: [{ $gte: ['$createdAt', today] }, '$totalCents', 0] } }, todaySales: { $sum: { $cond: [{ $gte: ['$createdAt', today] }, 1, 0] } } } },
    ]),
  ])
  const aggregate = sales[0] ?? { monthRevenueCents: 0, monthSales: 0, todayRevenueCents: 0, todaySales: 0 }
  response.json({ data: { products: productCount, customers: customerCount, lowStock: lowStockCount, monthRevenueCents: aggregate.monthRevenueCents, monthSales: aggregate.monthSales, todayRevenueCents: aggregate.todayRevenueCents, todaySales: aggregate.todaySales } })
}
