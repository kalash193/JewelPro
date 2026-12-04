import { createHash } from 'node:crypto'
import { RateLimitBucket } from '../models/rateLimit.model.js'

export class MongoRateLimitStore {
  #windowMs = 60_000

  init(options) {
    this.#windowMs = options.windowMs
  }

  async increment(key) {
    const id = createHash('sha256').update(key).digest('hex')
    const now = new Date()
    const newResetAt = new Date(now.getTime() + this.#windowMs)
    const row = await RateLimitBucket.collection.findOneAndUpdate(
      { _id: id },
      [{ $set: {
        totalHits: { $cond: [{ $gt: ['$resetAt', now] }, { $add: ['$totalHits', 1] }, 1] },
        resetAt: { $cond: [{ $gt: ['$resetAt', now] }, '$resetAt', newResetAt] },
      } }],
      { upsert: true, returnDocument: 'after' },
    )

    return { totalHits: row.totalHits, resetTime: row.resetAt }
  }

  async decrement(key) {
    const id = createHash('sha256').update(key).digest('hex')
    await RateLimitBucket.collection.updateOne({ _id: id }, { $inc: { totalHits: -1 } })
  }

  async resetKey(key) {
    const id = createHash('sha256').update(key).digest('hex')
    await RateLimitBucket.collection.deleteOne({ _id: id })
  }
}
