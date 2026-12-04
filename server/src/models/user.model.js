import mongoose from 'mongoose'

const userSchema = new mongoose.Schema({
  businessId: { type: String, required: true, index: true },
  businessName: { type: String, required: true, trim: true },
  email: { type: String, required: true, lowercase: true, trim: true },
  phone: { type: String, default: undefined, trim: true },
  name: { type: String, required: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ['owner', 'admin', 'manager', 'staff', 'sales', 'inventory', 'accountant', 'viewer'], default: 'viewer' },
  permissions: { type: [String], default: [] },
  branchIds: { type: [String], default: [] },
  isActive: { type: Boolean, default: true, index: true },
  emailVerifiedAt: { type: Date, default: null },
  authVersion: { type: Number, default: 0 },
}, { timestamps: true, versionKey: false })

userSchema.index({ email: 1 }, { unique: true })
userSchema.index({ phone: 1 }, { unique: true, partialFilterExpression: { phone: { $type: 'string' } } })
userSchema.index({ businessId: 1, role: 1, isActive: 1 })

export const User = mongoose.models.User ?? mongoose.model('User', userSchema)
