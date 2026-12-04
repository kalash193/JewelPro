import bcrypt from 'bcryptjs'
import { randomUUID } from 'node:crypto'
import mongoose from 'mongoose'
import { z } from 'zod'
import { connectMongo } from '../src/database/mongo.js'
import { User } from '../src/models/user.model.js'

const input = z.object({
  OWNER_EMAIL: z.string().trim().email(),
  OWNER_PASSWORD: z.string().min(12).max(128),
  OWNER_NAME: z.string().trim().min(2).max(100).default('Store owner'),
  BUSINESS_NAME: z.string().trim().min(2).max(120).default('JewelPro Store'),
})

const parsed = input.safeParse(process.env)
if (!parsed.success) {
  console.error('Set OWNER_EMAIL, OWNER_PASSWORD (at least 12 characters), and optionally OWNER_NAME and BUSINESS_NAME.')
  process.exitCode = 1
} else {
  const { OWNER_EMAIL, OWNER_PASSWORD, OWNER_NAME, BUSINESS_NAME } = parsed.data
  await connectMongo()

  const exists = await User.exists({ email: OWNER_EMAIL.toLowerCase() })
  if (exists) {
    console.error('An account with that email already exists.')
    process.exitCode = 1
  } else {
    const passwordHash = await bcrypt.hash(OWNER_PASSWORD, 12)
    await User.create({
      businessId: randomUUID(),
      businessName: BUSINESS_NAME,
      email: OWNER_EMAIL,
      name: OWNER_NAME,
      passwordHash,
      role: 'owner',
      permissions: [
        'products.read', 'products.create', 'products.update',
        'inventory.read', 'inventory.adjust',
        'sales.read', 'sales.create',
        'customers.read', 'customers.create',
        'suppliers.read', 'suppliers.create',
        'purchases.read', 'purchases.create',
        'reports.read', 'settings.manage',
      ],
      branchIds: ['main'],
      emailVerifiedAt: new Date(),
    })
    console.info(`Owner account created for ${OWNER_EMAIL}.`)
  }

  await mongoose.disconnect()
}
