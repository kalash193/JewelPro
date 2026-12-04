import mongoose from 'mongoose'

const passwordResetOtpSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  channel: { type: String, enum: ['email', 'phone'], required: true },
  codeHash: { type: String, required: true, select: false },
  attempts: { type: Number, default: 0 },
  expiresAt: { type: Date, required: true },
  consumedAt: { type: Date, default: null },
}, { timestamps: true, versionKey: false })

passwordResetOtpSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 })
passwordResetOtpSchema.index({ userId: 1, channel: 1, createdAt: -1 })

export const PasswordResetOtp = mongoose.models.PasswordResetOtp ?? mongoose.model('PasswordResetOtp', passwordResetOtpSchema)
