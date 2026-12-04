import { recordAuthEvent } from '../modules/auth/auth.audit.js'

export function requirePermission(permission) {
  return async (request, response, next) => {
    if (!request.auth?.permissions?.includes(permission)) {
      await recordAuthEvent({ request, event: 'auth.authorization.denied', user: request.auth, metadata: { permission } })
      return response.status(403).json({
        error: { code: 'FORBIDDEN', message: 'You do not have permission to perform this action.' },
      })
    }

    return next()
  }
}
