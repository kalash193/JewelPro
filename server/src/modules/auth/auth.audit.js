import { createHmac } from 'node:crypto'
import { env } from '../../config/env.js'
import { AuthAudit } from '../../models/authAudit.model.js'

function fingerprint(value) {
  if (!value) return null
  return createHmac('sha256', env.SESSION_SECRET).update(value).digest('hex')
}

export function recordAuthEvent({ request, event, user = null, targetUserId = null, email = null, metadata = {} }) {
  return AuthAudit.create({
    businessId: user?.businessId ?? null,
    actorUserId: user?._id?.toString() ?? null,
    targetUserId: targetUserId?.toString() ?? null,
    event,
    accountHash: fingerprint((email ?? user?.email)?.trim().toLowerCase()),
    ipHash: fingerprint(request.ip),
    userAgent: request.get('user-agent')?.slice(0, 300) ?? null,
    metadata,
  })
}
