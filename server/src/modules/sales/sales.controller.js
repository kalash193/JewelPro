import { randomBytes } from 'node:crypto'
import mongoose from 'mongoose'
import { z } from 'zod'
import { InventoryBalance, StockMovement } from '../../models/inventory.model.js'
import { Product } from '../../models/product.model.js'
import { Sale } from '../../models/sales.model.js'

const createSaleSchema = z.object({
  branchId: z.string().min(1).max(100).optional(),
  customerId: z.string().max(100).optional(),
  items: z.array(z.object({ productId: z.string().regex(/^[a-f\d]{24}$/i), quantity: z.number().int().min(1).max(100) })).min(1).max(100),
}).superRefine((value, context) => {
  const seen = new Set()
  for (const [index, item] of value.items.entries()) {
    if (seen.has(item.productId)) context.addIssue({ code: 'custom', path: ['items', index, 'productId'], message: 'Add each product once and set its quantity.' })
    seen.add(item.productId)
  }
})

function asPublicSale(sale) {
  return {
    id: sale._id.toString(),
    invoiceNo: sale.invoiceNo,
    items: sale.items,
    subtotalCents: sale.subtotalCents,
    discountCents: sale.discountCents,
    taxCents: sale.taxCents,
    totalCents: sale.totalCents,
    status: sale.status,
    createdAt: sale.createdAt,
  }
}

export async function createSale(request, response) {
  const parsed = createSaleSchema.safeParse(request.body)
  if (!parsed.success) return response.status(400).json({ error: { code: 'INVALID_SALE', message: parsed.error.issues[0]?.message ?? 'Check the sale items.' } })

  const branchId = parsed.data.branchId ?? request.auth.branchIds[0]
  if (!branchId || !request.auth.branchIds.includes(branchId)) {
    return response.status(403).json({ error: { code: 'BRANCH_FORBIDDEN', message: 'You do not have access to this branch.' } })
  }

  const session = await mongoose.startSession()
  let createdSale

  try {
    await session.withTransaction(async () => {
      const ids = parsed.data.items.map(item => new mongoose.Types.ObjectId(item.productId))
      const products = await Product.find({ _id: { $in: ids }, businessId: request.auth.businessId, status: 'active' })
        .select('_id sku name sellingPriceCents')
        .session(session)
        .lean()
      const productById = new Map(products.map(product => [product._id.toString(), product]))
      if (productById.size !== parsed.data.items.length) {
        const error = new Error('One or more products are unavailable.')
        error.status = 409
        error.code = 'PRODUCT_UNAVAILABLE'
        throw error
      }

      const saleItems = []
      const movementRows = []
      let subtotalCents = 0n
      for (const item of parsed.data.items) {
        const product = productById.get(item.productId)
        const lineTotal = BigInt(product.sellingPriceCents) * BigInt(item.quantity)
        subtotalCents += lineTotal
        if (subtotalCents > BigInt(Number.MAX_SAFE_INTEGER)) {
          const error = new Error('Sale total exceeds the supported limit.')
          error.status = 400
          error.code = 'SALE_TOTAL_TOO_LARGE'
          throw error
        }

        const balance = await InventoryBalance.findOneAndUpdate(
          { businessId: request.auth.businessId, branchId, productId: product._id, availableQty: { $gte: item.quantity } },
          { $inc: { availableQty: -item.quantity } },
          { returnDocument: 'after', session },
        )
        if (!balance) {
          const error = new Error(`${product.name} does not have enough available stock.`)
          error.status = 409
          error.code = 'INSUFFICIENT_STOCK'
          throw error
        }

        saleItems.push({ productId: product._id, sku: product.sku, name: product.name, quantity: item.quantity, unitPriceCents: product.sellingPriceCents, lineTotalCents: Number(lineTotal) })
        movementRows.push({ businessId: request.auth.businessId, branchId, productId: product._id, actorId: request.auth._id.toString(), type: 'sale', quantity: item.quantity, reason: 'Sale confirmed', reference: 'pending' })
      }

      const invoiceNo = `JP-${Date.now()}-${randomBytes(3).toString('hex').toUpperCase()}`
      const totalCents = Number(subtotalCents)
      const [sale] = await Sale.create([{
        businessId: request.auth.businessId,
        branchId,
        invoiceNo,
        customerId: parsed.data.customerId ?? null,
        createdById: request.auth._id.toString(),
        items: saleItems,
        subtotalCents: totalCents,
        discountCents: 0,
        taxCents: 0,
        totalCents,
        status: 'paid',
      }], { session })
      movementRows.forEach(row => { row.reference = invoiceNo })
      await StockMovement.insertMany(movementRows, { session })
      createdSale = sale
    })
  } catch (error) {
    if (error.status) return response.status(error.status).json({ error: { code: error.code, message: error.message } })
    throw error
  } finally {
    await session.endSession()
  }

  return response.status(201).json({ data: asPublicSale(createdSale) })
}

export async function listSales(request, response) {
  const page = Math.max(1, Number.parseInt(request.query.page, 10) || 1)
  const limit = Math.min(50, Math.max(1, Number.parseInt(request.query.limit, 10) || 20))
  const filter = { businessId: request.auth.businessId, branchId: { $in: request.auth.branchIds } }
  const [sales, total] = await Promise.all([
    Sale.find(filter).select('invoiceNo items subtotalCents discountCents taxCents totalCents status createdAt').sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Sale.countDocuments(filter),
  ])
  return response.json({ data: sales.map(asPublicSale), meta: { page, limit, total, pages: Math.ceil(total / limit) } })
}
