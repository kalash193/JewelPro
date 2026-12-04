import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { after, before, test } from 'node:test'
import bcrypt from 'bcryptjs'
import mongoose from 'mongoose'
import { app } from '../src/app.js'
import { connectMongo } from '../src/database/mongo.js'
import { sessionCookie } from '../src/config/session.js'
import { AuthAudit } from '../src/models/authAudit.model.js'
import { User } from '../src/models/user.model.js'

const businessId = `auth-test-${randomUUID()}`
const testEmail = `auth-${randomUUID()}@example.test`
const testPassword = 'integration-test-password-27'
const testAgent = `jewelpro-auth-test/${randomUUID()}`
const testIp = `198.51.100.${Number.parseInt(randomUUID().slice(0, 2), 16) % 254 + 1}`
let server
let baseUrl
let admin
let staff
const sessionIds = new Set()

async function fetchApp(path, options = {}) {
  return fetch(`${baseUrl}${path}`, { ...options, headers: { 'user-agent': testAgent, 'x-forwarded-for': testIp, ...options.headers } })
}
const createdBusinessIds = new Set([businessId])

function cookiePair(response) {
  const header = response.headers.getSetCookie().find(value => value.startsWith(`${sessionCookie.name}=`))
  assert.ok(header, 'expected the response to set a session cookie')
  const pair = header.split(';', 1)[0]
  const value = decodeURIComponent(pair.slice(pair.indexOf('=') + 1))
  const signed = value.startsWith('s:') ? value.slice(2) : value
  const sessionId = signed.slice(0, signed.lastIndexOf('.'))
  if (sessionId) sessionIds.add(sessionId)
  return pair
}

async function csrfSession() {
  const response = await fetchApp('/api/v1/auth/csrf')
  assert.equal(response.status, 200)
  return { cookie: cookiePair(response), csrfToken: (await response.json()).data.csrfToken }
}

async function signIn(email, password) {
  const initial = await csrfSession()
  const response = await fetchApp('/api/v1/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: initial.cookie, 'x-csrf-token': initial.csrfToken },
    body: JSON.stringify({ email, password }),
  })
  return { response, cookie: response.headers.getSetCookie().some(value => value.startsWith(`${sessionCookie.name}=`)) ? cookiePair(response) : initial.cookie }
}

before(async () => {
  await connectMongo()
  app.set('trust proxy', 1)
  await Promise.all([User.init(), AuthAudit.init()])
  const passwordHash = await bcrypt.hash(testPassword, 10)
  admin = await User.create({ businessId, businessName: 'Auth Test Workspace', email: testEmail, name: 'Test Admin', passwordHash, role: 'admin', permissions: [], branchIds: ['main'] })
  staff = await User.create({ businessId, businessName: 'Auth Test Workspace', email: `staff-${randomUUID()}@example.test`, name: 'Test Staff', passwordHash, role: 'staff', permissions: ['products.read'], branchIds: ['main'] })
  server = app.listen(0)
  await new Promise((resolve, reject) => {
    server.once('listening', resolve)
    server.once('error', reject)
  })
  baseUrl = `http://127.0.0.1:${server.address().port}`
})

after(async () => {
  if (baseUrl) {
    const cookieCollection = mongoose.connection.db.collection('sessions')
    for (const sessionId of sessionIds) await cookieCollection.deleteOne({ _id: sessionId })
    await User.deleteMany({ businessId: { $in: [...createdBusinessIds] } })
    await AuthAudit.deleteMany({ $or: [{ businessId: { $in: [...createdBusinessIds] } }, { userAgent: testAgent }] })
  }
  if (server) await new Promise(resolve => server.close(resolve))
  await mongoose.disconnect()
})

test('registration creates an Admin account with a bcrypt password and starts a cookie session', async () => {
  const initial = await csrfSession()
  const email = `registration-${randomUUID()}@example.test`
  const response = await fetchApp('/api/v1/auth/register', {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: initial.cookie, 'x-csrf-token': initial.csrfToken },
    body: JSON.stringify({ name: 'New Owner', businessName: 'New Workspace', email, password: testPassword }),
  })
  assert.equal(response.status, 201)
  const result = await response.json()
  createdBusinessIds.add(result.data.user.businessId)
  assert.equal(result.data.user.role, 'admin')
  assert.ok(result.data.csrfToken)
  assert.ok(cookiePair(response))
  const savedUser = await User.findById(result.data.user.id).select('+passwordHash')
  assert.notEqual(savedUser.passwordHash, testPassword)
  assert.equal(await bcrypt.compare(testPassword, savedUser.passwordHash), true)
  assert.equal(await AuthAudit.exists({ businessId: savedUser.businessId, event: 'auth.registration.succeeded' }) !== null, true)
})

test('login succeeds and returns only safe user data', async () => {
  const { response, cookie } = await signIn(testEmail, testPassword)
  assert.equal(response.status, 200)
  const result = await response.json()
  assert.equal(result.data.user.id, admin._id.toString())
  assert.equal(result.data.user.role, 'admin')
  assert.ok(result.data.user.permissions.includes('users.manage'))
  assert.equal(Object.hasOwn(result.data.user, 'passwordHash'), false)
  const current = await fetchApp('/api/v1/auth/me', { headers: { cookie } })
  assert.equal(current.status, 200)
  assert.equal((await current.json()).data.user.email, testEmail)
})

test('invalid credentials return a generic authentication error', async () => {
  const { response } = await signIn(testEmail, 'wrong-password')
  assert.equal(response.status, 401)
  assert.equal((await response.json()).error.message, 'Email or password is incorrect.')
  assert.ok(await AuthAudit.exists({ event: 'auth.login.failed', accountHash: { $ne: null }, userAgent: testAgent }))
})

test('expired session cookies are rejected and audited', async () => {
  const { response: loginResponse, cookie } = await signIn(testEmail, testPassword)
  assert.equal(loginResponse.status, 200)
  const sessionValue = decodeURIComponent(cookie.slice(cookie.indexOf('=') + 1))
  const signed = sessionValue.startsWith('s:') ? sessionValue.slice(2) : sessionValue
  const sessionId = signed.slice(0, signed.lastIndexOf('.'))
  await mongoose.connection.db.collection('sessions').updateOne({ _id: sessionId }, { $set: { expires: new Date(Date.now() - 60_000) } })
  const response = await fetchApp('/api/v1/auth/me', { headers: { cookie } })
  assert.equal(response.status, 401)
  assert.ok(await AuthAudit.exists({ event: 'auth.session.expired', userAgent: testAgent }))
})

test('logout invalidates the session and clears the cookie', async () => {
  const { response: loginResponse, cookie } = await signIn(testEmail, testPassword)
  assert.equal(loginResponse.status, 200)
  const csrfToken = (await loginResponse.json()).data.csrfToken
  const logoutResponse = await fetchApp('/api/v1/auth/logout', {
    method: 'POST',
    headers: { cookie, 'x-csrf-token': csrfToken },
  })
  assert.equal(logoutResponse.status, 200)
  assert.ok(logoutResponse.headers.getSetCookie().some(value => value.startsWith(`${sessionCookie.name}=`) && value.includes('Expires=Thu, 01 Jan 1970')))
  const current = await fetchApp('/api/v1/auth/me', { headers: { cookie } })
  assert.equal(current.status, 401)
  assert.ok(await AuthAudit.exists({ businessId, event: 'auth.logout', userAgent: testAgent }))
})

test('unauthenticated access returns 401 and Staff cannot manage users', async () => {
  const noSession = await fetchApp('/api/v1/auth/users')
  assert.equal(noSession.status, 401)
  const { response: loginResponse, cookie } = await signIn(staff.email, testPassword)
  assert.equal(loginResponse.status, 200)
  const csrfToken = (await loginResponse.json()).data.csrfToken
  const denied = await fetchApp('/api/v1/auth/users', {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie, 'x-csrf-token': csrfToken },
    body: JSON.stringify({ name: 'Should Not Exist', email: `denied-${randomUUID()}@example.test`, password: testPassword, role: 'staff' }),
  })
  assert.equal(denied.status, 403)
  assert.ok(await AuthAudit.exists({ businessId, event: 'auth.authorization.denied' }))
})

test('Admin can create Manager and Staff accounts with scoped permissions', async () => {
  const { response: loginResponse, cookie } = await signIn(testEmail, testPassword)
  assert.equal(loginResponse.status, 200)
  const csrfToken = (await loginResponse.json()).data.csrfToken
  const response = await fetchApp('/api/v1/auth/users', {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie, 'x-csrf-token': csrfToken },
    body: JSON.stringify({ name: 'New Manager', email: `manager-${randomUUID()}@example.test`, password: testPassword, role: 'manager' }),
  })
  assert.equal(response.status, 201)
  const result = await response.json()
  assert.equal(result.data.user.role, 'manager')
  assert.equal(result.data.user.permissions.includes('users.manage'), false)
})
