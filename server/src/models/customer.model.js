import mongoose from 'mongoose'

const customerSchema = new mongoose.Schema({
  businessId: { type: String, required: true },
  name: { type: String, required: true, trim: true },
  email: { type: String, lowercase: true, trim: true, default: null },
  phone: { type: String, trim: true, default: null },
  notes: { type: String, maxlength: 2_000, default: '' },
}, { timestamps: true, versionKey: false })

customerSchema.index({ businessId: 1, name: 1 })
customerSchema.index({ businessId: 1, phone: 1 })

export const Customer = mongoose.models.Customer ?? mongoose.model('Customer', customerSchema)
