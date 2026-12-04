import mongoose from 'mongoose'

const rateLimitSchema = new mongoose.Schema({
  _id: String,
  totalHits: { type: Number, default: 0 },
  resetAt: { type: Date, required: true },
}, { versionKey: false })

rateLimitSchema.index({ resetAt: 1 }, { expireAfterSeconds: 0 })

export const RateLimitBucket = mongoose.models.RateLimitBucket ?? mongoose.model('RateLimitBucket', rateLimitSchema)
