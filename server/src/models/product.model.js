import mongoose from 'mongoose'

const productSchema = new mongoose.Schema({
  businessId: { type: String, required: true, index: true },
  sku: { type: String, required: true, trim: true, uppercase: true },
  barcode: { type: String, trim: true, default: null },
  name: { type: String, required: true, trim: true, maxlength: 160 },
  category: { type: String, required: true, trim: true, index: true },
  metalType: { type: String, required: true, trim: true },
  purity: { type: String, required: true, trim: true },
  grossWeightGrams: { type: mongoose.Schema.Types.Decimal128, required: true },
  netWeightGrams: { type: mongoose.Schema.Types.Decimal128, required: true },
  stoneWeightGrams: { type: mongoose.Schema.Types.Decimal128, default: '0' },
  makingChargeCents: { type: Number, default: 0, min: 0 },
  sellingPriceCents: { type: Number, required: true, min: 0 },
  images: [{ url: { type: String, required: true }, altText: String, isPrimary: { type: Boolean, default: false } }],
  status: { type: String, enum: ['active', 'archived'], default: 'active', index: true },
  createdById: { type: String, required: true },
}, { timestamps: true, versionKey: false })

productSchema.index({ businessId: 1, sku: 1 }, { unique: true })
productSchema.index({ businessId: 1, name: 1, status: 1 })
productSchema.index({ businessId: 1, category: 1, status: 1 })
productSchema.index({ businessId: 1, createdAt: -1 })

export const Product = mongoose.models.Product ?? mongoose.model('Product', productSchema)
