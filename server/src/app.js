import cors from 'cors'
import express from 'express'
import { ipKeyGenerator, rateLimit } from 'express-rate-limit'
import session from 'express-session'
import helmet from 'helmet'
import { env } from './config/env.js'
import { sessionCookie } from './config/session.js'
import { sessionStore } from './database/sessionStore.js'
import { csrfProtection } from './middleware/csrf.js'
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js'
import { MongoRateLimitStore } from './middleware/mongoRateLimitStore.js'
import { healthRouter } from './middleware/health.routes.js'
import { authRouter } from './modules/auth/auth.routes.js'
import { productsRouter } from './modules/products/product.routes.js'
import { salesRouter } from './modules/sales/sales.routes.js'
import { erpRouter } from './modules/erp/erp.routes.js'

export const app = express()

app.disable('x-powered-by')
if (env.NODE_ENV === 'production') app.set('trust proxy', 1)
app.use(helmet())
app.use(cors({ origin: env.FRONTEND_ORIGIN, credentials: true }))
app.use(express.json({ limit: '1mb' }))
app.use('/api', (request, response, next) => {
  response.set('Cache-Control', 'private, no-store')
  next()
})
app.use(session({
  name: sessionCookie.name,
  secret: env.SESSION_SECRET,
  store: sessionStore,
  resave: false,
  saveUninitialized: false,
  rolling: true,
  cookie: sessionCookie,
}))
app.use('/api', rateLimit({
  windowMs: 60_000,
  limit: 120,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  store: new MongoRateLimitStore(),
  keyGenerator: request => `api:${ipKeyGenerator(request.ip)}`,
}))
app.use('/api/v1', csrfProtection)

app.use('/api/v1/health', healthRouter)
app.use('/api/v1/auth', authRouter)
app.use('/api/v1/products', productsRouter)
app.use('/api/v1/sales', salesRouter)
app.use('/api/v1', erpRouter)
app.use(notFoundHandler)
app.use(errorHandler)

export default app
