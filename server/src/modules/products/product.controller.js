import { z } from 'zod'
import { InventoryBalance } from '../../models/inventory.model.js'
import { Product } from '../../models/product.model.js'

const decimalGrams = z.string().regex(/^\d{1,8}(\.\d{1,3})?$/, 'Enter a non-negative weight with up to 3 decimal places.')
const listSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  q: z.string().trim().max(120).optional(),
  category: z.string().trim().max(80).optional(),
})
const createSchema = z.object({
  sku: z.string().trim().min(1).max(40),
  name: z.string().trim().min(1).max(160),
  category: z.string().trim().min(1).max(80),
  metalType: z.string().trim().min(1).max(60),
  purity: z.string().trim().min(1).max(30),
  grossWeightGrams: decimalGrams,
  netWeightGrams: decimalGrams,
  stoneWeightGrams: decimalGrams.default('0'),
  makingChargeCents: z.number().int().safe().min(0).default(0),
  sellingPriceCents: z.number().int().safe().min(0),
  images: z.array(z.object({ url: z.string().url().max(2_000), altText: z.string().max(200).optional(), isPrimary: z.boolean().default(false) })).max(10).default([]),
})

function asGrams(value) {
  return Number(value.toString())
}

function serializeProduct(product, stockQuantity = 0) {
  return {
    id: product._id.toString(),
    sku: product.sku,
    name: product.name,
    category: product.category,
    metalType: product.metalType,
    purity: product.purity,
    grossWeightGrams: product.grossWeightGrams.toString(),
    netWeightGrams: product.netWeightGrams.toString(),
    stoneWeightGrams: product.stoneWeightGrams.toString(),
    makingChargeCents: product.makingChargeCents,
    sellingPriceCents: product.sellingPriceCents,
    stockQuantity,
    images: product.images,
    status: product.status,
    updatedAt: product.updatedAt,
  }
}

export async function listProducts(request, response) {
  const parsed = listSchema.safeParse(request.query)
  if (!parsed.success) return response.status(400).json({ error: { code: 'INVALID_QUERY', message: 'Check the product filters and try again.' } })

  const { page, limit, q, category } = parsed.data
  const filter = { businessId: request.auth.businessId, status: 'active' }
  if (category) filter.category = category
  if (q) {
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    filter.$or = [{ name: { $regex: escaped, $options: 'i' } }, { sku: { $regex: escaped, $options: 'i' } }]
  }

  const [products, total] = await Promise.all([
    Product.find(filter).select('sku name category metalType purity grossWeightGrams netWeightGrams stoneWeightGrams makingChargeCents sellingPriceCents images status updatedAt').sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Product.countDocuments(filter),
  ])
  const productIds = products.map(product => product._id)
  const stockRows = await InventoryBalance.aggregate([
    { $match: { businessId: request.auth.businessId, branchId: { $in: request.auth.branchIds }, productId: { $in: productIds } } },
    { $group: { _id: '$productId', quantity: { $sum: '$availableQty' } } },
  ])
  const stockByProduct = new Map(stockRows.map(row => [row._id.toString(), row.quantity]))

  response.json({ data: products.map(product => serializeProduct(product, stockByProduct.get(product._id.toString()) ?? 0)), meta: { page, limit, total, pages: Math.ceil(total / limit) } })
}

export async function createProduct(request, response) {
  const parsed = createSchema.safeParse(request.body)
  if (!parsed.success) {
    return response.status(400).json({ error: { code: 'INVALID_PRODUCT', message: parsed.error.issues[0]?.message ?? 'Check the product details.' } })
  }

  const data = parsed.data
  if (asGrams(data.netWeightGrams) > asGrams(data.grossWeightGrams) || asGrams(data.stoneWeightGrams) > asGrams(data.grossWeightGrams)) {
    return response.status(400).json({ error: { code: 'INVALID_WEIGHT', message: 'Net and stone weight cannot exceed gross weight.' } })
  }

  try {
    const product = await Product.create({ ...data, businessId: request.auth.businessId, createdById: request.auth._id.toString() })
    return response.status(201).json({ data: serializeProduct(product, 0) })
  } catch (error) {
    if (error?.code === 11000) return response.status(409).json({ error: { code: 'SKU_EXISTS', message: 'A product with that SKU already exists.' } })
    throw error
  }
}
