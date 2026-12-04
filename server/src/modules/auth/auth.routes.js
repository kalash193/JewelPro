import { Router } from 'express'
import { ipKeyGenerator, rateLimit } from 'express-rate-limit'
import { requireAuth } from '../../middleware/requireAuth.js'
import { requirePermission } from '../../middleware/requirePermission.js'
import { MongoRateLimitStore } from '../../middleware/mongoRateLimitStore.js'
import { confirmPasswordReset, createTeamUser, currentSession, issueCsrfToken, listUsers, login, logout, register, requestPasswordReset } from './auth.controller.js'

export const authRouter = Router()

const loginLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  store: new MongoRateLimitStore(),
  keyGenerator: request => `login:${ipKeyGenerator(request.ip)}`,
  message: { error: { code: 'LOGIN_RATE_LIMITED', message: 'Too many sign-in attempts. Try again later.' } },
})

const registrationLimiter = rateLimit({
  windowMs: 60 * 60_000,
  limit: 5,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  store: new MongoRateLimitStore(),
  keyGenerator: request => `registration:${ipKeyGenerator(request.ip)}`,
  message: { error: { code: 'REGISTRATION_RATE_LIMITED', message: 'Too many registration attempts. Try again later.' } },
})

const passwordResetRequestLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 5,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  store: new MongoRateLimitStore(),
  keyGenerator: request => `password-reset-request:${ipKeyGenerator(request.ip)}`,
  message: { error: { code: 'RESET_RATE_LIMITED', message: 'Too many reset requests. Try again later.' } },
})

const passwordResetConfirmLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  store: new MongoRateLimitStore(),
  keyGenerator: request => `password-reset-confirm:${ipKeyGenerator(request.ip)}`,
  message: { error: { code: 'RESET_RATE_LIMITED', message: 'Too many code attempts. Try again later.' } },
})

authRouter.get('/csrf', issueCsrfToken)
authRouter.post('/register', registrationLimiter, register)
authRouter.post('/login', loginLimiter, login)
authRouter.post('/password-reset/request', passwordResetRequestLimiter, requestPasswordReset)
authRouter.post('/password-reset/confirm', passwordResetConfirmLimiter, confirmPasswordReset)
authRouter.get('/me', requireAuth, currentSession)
authRouter.post('/logout', requireAuth, logout)
authRouter.get('/users', requireAuth, requirePermission('users.manage'), listUsers)
authRouter.post('/users', requireAuth, requirePermission('users.manage'), createTeamUser)
