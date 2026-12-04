import mongoose from 'mongoose'

const purchaseSchema = new mongoose.Schema({
  businessId: { type: String, required: true },
  branchId: { type: String, required: true },
  supplierId: { type: String, default: null },
  orderNo: { type: String, required: true },
  createdById: { type: String, required: true },
  totalCents: { type: Number, required: true, min: 0 },
  status: { type: String, enum: ['draft', 'ordered', 'part_received', 'received', 'cancelled'], default: 'draft' },
  receivedAt: { type: Date, default: null },
}, { timestamps: true, versionKey: false })

purchaseSchema.index({ businessId: 1, orderNo: 1 }, { unique: true })
purchaseSchema.index({ businessId: 1, createdAt: -1 })

export const Purchase = mongoose.models.Purchase ?? mongoose.model('Purchase', purchaseSchema)
