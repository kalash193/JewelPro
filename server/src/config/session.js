import { env } from './env.js'

export const sessionCookie = {
  name: env.NODE_ENV === 'production' ? '__Host-jewelpro.sid' : 'jewelpro.sid',
  httpOnly: true,
  secure: env.NODE_ENV === 'production',
  sameSite: env.SESSION_COOKIE_SAME_SITE,
  path: '/',
  maxAge: 8 * 60 * 60 * 1000,
}
