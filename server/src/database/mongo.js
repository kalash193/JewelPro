import mongoose from 'mongoose'
import { env } from '../config/env.js'

const cache = globalThis.__jewelProMongo ??= { connection: null, promise: null }

export async function connectMongo() {
  if (mongoose.connection.readyState === 1) return mongoose.connection

  if (!cache.promise) {
    cache.promise = mongoose.connect(env.MONGODB_URI, {
      maxPoolSize: 10,
      minPoolSize: 0,
      serverSelectionTimeoutMS: 5_000,
    }).then(instance => {
      cache.connection = instance.connection
      return instance.connection
    }).catch(error => {
      cache.promise = null
      throw error
    })
  }

  return cache.promise
}

export function getMongoClient() {
  return connectMongo().then(connection => connection.getClient())
}
