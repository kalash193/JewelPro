import { User } from '../models/user.model.js'
import { recordAuthEvent } from '../modules/auth/auth.audit.js'
import { permissionsForRole } from '../modules/auth/auth.policy.js'
import { sessionCookie } from '../config/session.js'

export async function requireAuth(request, response, next) {
  try {
    const userId = request.session?.userId
    if (!userId) {
      const hasCookie = request.headers.cookie?.split(';').some(cookie => cookie.trim().startsWith(`${sessionCookie.name}=`))
      if (hasCookie && !request.session?.csrfToken) {
        await recordAuthEvent({ request, event: 'auth.session.expired' })
      }
      return response.status(401).json({ error: { code: 'UNAUTHENTICATED', message: 'Sign in to continue.' } })
    }

    const user = await User.findOne({ _id: userId, isActive: true })
      .select('_id businessId businessName email name role permissions branchIds authVersion')
      .lean()

    if (!user) {
      await recordAuthEvent({ request, event: 'auth.session.invalidated', targetUserId: userId })
      request.session.destroy(() => {})
      return response.status(401).json({ error: { code: 'UNAUTHENTICATED', message: 'Sign in to continue.' } })
    }

    if ((request.session.authVersion ?? 0) !== (user.authVersion ?? 0)) {
      await recordAuthEvent({ request, event: 'auth.session.invalidated', targetUserId: userId, metadata: { reason: 'password_reset' } })
      request.session.destroy(() => {})
      return response.status(401).json({ error: { code: 'UNAUTHENTICATED', message: 'Sign in to continue.' } })
    }

    user.permissions = permissionsForRole(user.role, user.permissions)
    request.auth = user
    return next()
  } catch (error) {
    return next(error)
  }
}
