import mongoose from 'mongoose'

const inventoryBalanceSchema = new mongoose.Schema({
  businessId: { type: String, required: true },
  branchId: { type: String, required: true },
  productId: { type: mongoose.Schema.Types.ObjectId, required: true, ref: 'Product' },
  availableQty: { type: Number, default: 0, min: 0 },
  reservedQty: { type: Number, default: 0, min: 0 },
}, { timestamps: true, versionKey: false })

inventoryBalanceSchema.index({ productId: 1, branchId: 1 }, { unique: true })
inventoryBalanceSchema.index({ businessId: 1, branchId: 1, availableQty: 1 })

export const InventoryBalance = mongoose.models.InventoryBalance ?? mongoose.model('InventoryBalance', inventoryBalanceSchema)

const stockMovementSchema = new mongoose.Schema({
  businessId: { type: String, required: true },
  branchId: { type: String, required: true },
  productId: { type: mongoose.Schema.Types.ObjectId, required: true, ref: 'Product' },
  actorId: { type: String, required: true },
  type: { type: String, enum: ['receipt', 'sale', 'transfer_in', 'transfer_out', 'adjustment', 'return'], required: true },
  quantity: { type: Number, required: true, min: 1 },
  reason: { type: String, required: true, trim: true },
  reference: { type: String, default: null },
}, { timestamps: true, versionKey: false })

stockMovementSchema.index({ businessId: 1, branchId: 1, createdAt: -1 })
stockMovementSchema.index({ productId: 1, createdAt: -1 })

export const StockMovement = mongoose.models.StockMovement ?? mongoose.model('StockMovement', stockMovementSchema)
