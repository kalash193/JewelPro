import { Router } from 'express'
import { connectMongo } from '../database/mongo.js'

export const healthRouter = Router()

healthRouter.get('/live', (_request, response) => {
  response.set('Cache-Control', 'no-store')
  response.json({ data: { status: 'ok' } })
})

healthRouter.get('/ready', async (_request, response) => {
  await connectMongo()
  response.set('Cache-Control', 'no-store')
  response.json({ data: { status: 'ready', database: 'connected' } })
})
