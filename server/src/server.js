import { app } from './app.js'
import { env } from './config/env.js'
import { connectMongo } from './database/mongo.js'
import mongoose from 'mongoose'

await connectMongo()

const server = app.listen(env.PORT, () => {
  console.info(`JewelPro API listening on http://localhost:${env.PORT}`)
})

let isShuttingDown = false

async function shutdown(signal) {
  if (isShuttingDown) return
  isShuttingDown = true
  console.info(`${signal} received; closing the API server.`)

  server.close(async error => {
    try {
      await mongoose.disconnect()
    } finally {
      process.exit(error ? 1 : 0)
    }
  })

  setTimeout(() => process.exit(1), 10_000).unref()
}

process.on('SIGINT', () => void shutdown('SIGINT'))
process.on('SIGTERM', () => void shutdown('SIGTERM'))
