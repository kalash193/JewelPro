import mongoose from 'mongoose'

const authAuditSchema = new mongoose.Schema({
  businessId: { type: String, default: null, index: true },
  actorUserId: { type: String, default: null },
  targetUserId: { type: String, default: null },
  event: { type: String, required: true },
  accountHash: { type: String, default: null },
  ipHash: { type: String, default: null },
  userAgent: { type: String, default: null, maxlength: 300 },
  metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
}, { timestamps: { createdAt: true, updatedAt: false }, versionKey: false })

authAuditSchema.index({ businessId: 1, createdAt: -1 })
authAuditSchema.index({ event: 1, createdAt: -1 })

export const AuthAudit = mongoose.models.AuthAudit ?? mongoose.model('AuthAudit', authAuditSchema)
