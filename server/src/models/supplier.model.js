import mongoose from 'mongoose'

const supplierSchema = new mongoose.Schema({
  businessId: { type: String, required: true },
  name: { type: String, required: true, trim: true },
  email: { type: String, lowercase: true, trim: true, default: null },
  phone: { type: String, trim: true, default: null },
  address: { type: String, maxlength: 500, default: '' },
}, { timestamps: true, versionKey: false })

supplierSchema.index({ businessId: 1, name: 1 })

export const Supplier = mongoose.models.Supplier ?? mongoose.model('Supplier', supplierSchema)
