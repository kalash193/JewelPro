import mongoose from 'mongoose'

const saleItemSchema = new mongoose.Schema({
  productId: { type: mongoose.Schema.Types.ObjectId, required: true },
  sku: { type: String, required: true },
  name: { type: String, required: true },
  quantity: { type: Number, required: true, min: 1 },
  unitPriceCents: { type: Number, required: true, min: 0 },
  lineTotalCents: { type: Number, required: true, min: 0 },
}, { _id: false })

const saleSchema = new mongoose.Schema({
  businessId: { type: String, required: true },
  branchId: { type: String, required: true },
  invoiceNo: { type: String, required: true },
  customerId: { type: String, default: null },
  createdById: { type: String, required: true },
  items: { type: [saleItemSchema], required: true },
  subtotalCents: { type: Number, required: true, min: 0 },
  discountCents: { type: Number, default: 0, min: 0 },
  taxCents: { type: Number, default: 0, min: 0 },
  totalCents: { type: Number, required: true, min: 0 },
  status: { type: String, enum: ['paid', 'part_paid', 'refunded'], default: 'paid' },
}, { timestamps: true, versionKey: false })

saleSchema.index({ businessId: 1, invoiceNo: 1 }, { unique: true })
saleSchema.index({ businessId: 1, createdAt: -1 })
saleSchema.index({ businessId: 1, branchId: 1, createdAt: -1 })

export const Sale = mongoose.models.Sale ?? mongoose.model('Sale', saleSchema)
