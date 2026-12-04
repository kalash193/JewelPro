import MongoStore from 'connect-mongo'
import { getMongoClient } from './mongo.js'

export const sessionStore = MongoStore.create({
  clientPromise: getMongoClient(),
  collectionName: 'sessions',
  ttl: 8 * 60 * 60,
  touchAfter: 5 * 60,
  autoRemove: 'native',
})
