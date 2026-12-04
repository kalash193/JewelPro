import { randomUUID } from 'node:crypto'
import mongoose from 'mongoose'
import { connectMongo } from '../src/database/mongo.js'
import { InventoryBalance, StockMovement } from '../src/models/inventory.model.js'
import { Product } from '../src/models/product.model.js'
import { Sale } from '../src/models/sales.model.js'
import { createSale } from '../src/modules/sales/sales.controller.js'

function makeResponse() {
  return {
    statusCode: 200,
    body: null,
    status(statusCode) { this.statusCode = statusCode; return this },
    json(body) { this.body = body; return this },
  }
}

async function run() {
  await connectMongo()
  const hello = await mongoose.connection.db.admin().command({ hello: 1 })
  if (!hello.setName || !hello.isWritablePrimary) {
    throw new Error('MONGODB_URI must connect to a writable MongoDB replica set. Configure a replica set locally or use an Atlas replica-set URI.')
  }

  const businessId = `verify-${randomUUID()}`
  const branchId = 'verification'
  const actorId = new mongoose.Types.ObjectId().toString()
  let products = []

  try {
    products = await Product.create([
      { businessId, sku: `${businessId}-A`, name: 'Verification sample ring', category: 'Rings', metalType: 'Gold', purity: '22K', grossWeightGrams: '2.500', netWeightGrams: '2.500', sellingPriceCents: 12500, createdById: actorId },
      { businessId, sku: `${businessId}-B`, name: 'Verification rollback ring', category: 'Rings', metalType: 'Gold', purity: '22K', grossWeightGrams: '1.500', netWeightGrams: '1.500', sellingPriceCents: 7500, createdById: actorId },
    ])

    await InventoryBalance.create([
      { businessId, branchId, productId: products[0]._id, availableQty: 2, reservedQty: 0 },
      { businessId, branchId, productId: products[1]._id, availableQty: 0, reservedQty: 0 },
    ])

    const auth = { _id: actorId, businessId, branchIds: [branchId] }
    const rollbackResponse = makeResponse()
    await createSale({ auth, body: { items: [
      { productId: products[0]._id.toString(), quantity: 1 },
      { productId: products[1]._id.toString(), quantity: 1 },
    ] } }, rollbackResponse)
    const rolledBackBalance = await InventoryBalance.findOne({ businessId, productId: products[0]._id }).lean()
    const rollbackSaleCount = await Sale.countDocuments({ businessId })
    const rollbackMovementCount = await StockMovement.countDocuments({ businessId })
    if (rollbackResponse.statusCode !== 409 || rolledBackBalance.availableQty !== 2 || rollbackSaleCount !== 0 || rollbackMovementCount !== 0) {
      throw new Error('Rollback verification failed: rejected sale did not leave all records unchanged.')
    }

    const saleResponse = makeResponse()
    await createSale({ auth, body: { items: [{ productId: products[0]._id.toString(), quantity: 1 }] } }, saleResponse)
    const invoiceNo = saleResponse.body?.data?.invoiceNo
    const [savedSale, savedBalance, savedMovement] = await Promise.all([
      Sale.findOne({ businessId, invoiceNo }).lean(),
      InventoryBalance.findOne({ businessId, productId: products[0]._id }).lean(),
      StockMovement.findOne({ businessId, productId: products[0]._id, reference: invoiceNo }).lean(),
    ])

    if (saleResponse.statusCode !== 201 || !savedSale || savedBalance?.availableQty !== 1 || !savedMovement) {
      throw new Error('Sale verification failed: expected sale, inventory decrement, and stock movement were not all committed.')
    }

    console.info(`MongoDB connected to replica set "${hello.setName}".`)
    console.info('Transaction rollback check passed: rejected sample sale left no partial changes.')
    console.info(`Sample sale transaction passed: ${invoiceNo} saved, stock decremented to ${savedBalance.availableQty}, stock movement recorded.`)
  } finally {
    await Sale.deleteMany({ businessId })
    await StockMovement.deleteMany({ businessId })
    await InventoryBalance.deleteMany({ businessId })
    await Product.deleteMany({ businessId })
    await mongoose.disconnect()
  }
}

run().catch(error => {
  console.error(`MongoDB verification failed: ${error.message}`)
  process.exitCode = 1
  void mongoose.disconnect()
})
