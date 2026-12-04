import { createHmac, randomBytes, randomInt, randomUUID, timingSafeEqual } from 'node:crypto'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { sessionCookie } from '../../config/session.js'
import { User } from '../../models/user.model.js'
import { PasswordResetOtp } from '../../models/passwordResetOtp.model.js'
import { recordAuthEvent } from './auth.audit.js'
import { permissionsForRole, safeUser } from './auth.policy.js'
import { deliverResetCode, isResetDeliveryConfigured } from './passwordReset.delivery.js'

const emailSchema = z.string().trim().email().max(254).transform(value => value.toLowerCase())
const passwordSchema = z.string().min(12).max(128)
const phoneSchema = z.string().trim().regex(/^\+[1-9]\d{7,14}$/, 'Use an international phone number such as +919876543210.')

const credentialsSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(128),
})

const registrationSchema = z.object({
  name: z.string().trim().min(2).max(100),
  businessName: z.string().trim().min(2).max(120),
  email: emailSchema,
  phone: phoneSchema.optional(),
  password: passwordSchema,
})

const teamMemberSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: emailSchema,
  phone: phoneSchema.optional(),
  password: passwordSchema,
  role: z.enum(['admin', 'manager', 'staff']),
  branchIds: z.array(z.string().trim().min(1).max(100)).min(1).max(50).optional(),
})

function regenerateSession(session) {
  return new Promise((resolve, reject) => {
    session.regenerate(error => error ? reject(error) : resolve())
  })
}

function validationError(response, code, message, details) {
  return response.status(400).json({ error: { code, message, details } })
}

function startSessionForUser(request, user) {
  return new Promise((resolve, reject) => {
    request.session.userId = user._id.toString()
    request.session.authVersion = user.authVersion ?? 0
    request.session.csrfToken = randomBytes(32).toString('hex')
    request.session.save(error => error ? reject(error) : resolve(request.session.csrfToken))
  })
}

export function issueCsrfToken(request, response) {
  request.session.csrfToken ??= randomBytes(32).toString('hex')
  response.set('Cache-Control', 'private, no-store')
  response.json({ data: { csrfToken: request.session.csrfToken } })
}

export async function register(request, response) {
  const parsed = registrationSchema.safeParse(request.body)
  if (!parsed.success) {
    await recordAuthEvent({ request, event: 'auth.registration.failed', email: typeof request.body?.email === 'string' ? request.body.email : null, metadata: { reason: 'invalid_input' } })
    return validationError(response, 'INVALID_REGISTRATION', 'Check the registration details.', parsed.error.issues.map(issue => ({ field: issue.path.join('.'), message: issue.message })))
  }

  const { name, businessName, email, phone, password } = parsed.data
  const passwordHash = await bcrypt.hash(password, 12)
  let user

  try {
    user = await User.create({
      businessId: randomUUID(),
      businessName,
      email,
      phone,
      name,
      passwordHash,
      role: 'admin',
      permissions: permissionsForRole('admin'),
      branchIds: ['main'],
      emailVerifiedAt: null,
    })
  } catch (error) {
    if (error?.code === 11000) {
      await recordAuthEvent({ request, event: 'auth.registration.failed', email, metadata: { reason: 'account_exists' } })
      return response.status(409).json({ error: { code: 'ACCOUNT_EXISTS', message: 'An account with that email or phone number already exists.' } })
    }
    throw error
  }

  await regenerateSession(request.session)
  const csrfToken = await startSessionForUser(request, user)
  await recordAuthEvent({ request, event: 'auth.registration.succeeded', user, email })
  response.set('Cache-Control', 'private, no-store')
  return response.status(201).json({ data: { user: safeUser(user), csrfToken } })
}

export async function login(request, response) {
  const parsed = credentialsSchema.safeParse(request.body)
  if (!parsed.success) {
    await recordAuthEvent({ request, event: 'auth.login.failed', email: typeof request.body?.email === 'string' ? request.body.email : null, metadata: { reason: 'invalid_input' } })
    return validationError(response, 'INVALID_CREDENTIALS', 'Enter a valid email and password.')
  }

  const email = parsed.data.email.toLowerCase()
  const user = await User.findOne({ email, isActive: true }).select('+passwordHash')
  const passwordMatches = user ? await bcrypt.compare(parsed.data.password, user.passwordHash) : false

  if (!passwordMatches || !user) {
    await recordAuthEvent({ request, event: 'auth.login.failed', user, email, metadata: { reason: 'credentials_rejected' } })
    return response.status(401).json({ error: { code: 'SIGN_IN_FAILED', message: 'Email or password is incorrect.' } })
  }

  await regenerateSession(request.session)
  const csrfToken = await startSessionForUser(request, user)
  await recordAuthEvent({ request, event: 'auth.login.succeeded', user })
  response.set('Cache-Control', 'private, no-store')
  return response.json({ data: { user: safeUser(user), csrfToken } })
}

export function currentSession(request, response) {
  response.set('Cache-Control', 'private, no-store')
  response.json({ data: { user: safeUser(request.auth) } })
}

export async function logout(request, response, next) {
  try {
    await recordAuthEvent({ request, event: 'auth.logout', user: request.auth })
    request.session.destroy(error => {
      if (error) return next(error)
      response.clearCookie(sessionCookie.name, {
        httpOnly: sessionCookie.httpOnly,
        secure: sessionCookie.secure,
        sameSite: sessionCookie.sameSite,
        path: sessionCookie.path,
      })
      response.set('Cache-Control', 'private, no-store')
      return response.json({ data: { signedOut: true } })
    })
  } catch (error) {
    return next(error)
  }
}

export async function listUsers(request, response) {
  const users = await User.find({ businessId: request.auth.businessId })
    .select('_id name email role branchIds isActive createdAt')
    .sort({ createdAt: 1, _id: 1 })
    .lean()
  response.set('Cache-Control', 'private, no-store')
  return response.json({ data: users.map(user => ({ id: user._id.toString(), name: user.name, email: user.email, role: user.role, branchIds: user.branchIds, isActive: user.isActive, createdAt: user.createdAt })) })
}

export async function createTeamUser(request, response) {
  const parsed = teamMemberSchema.safeParse(request.body)
  if (!parsed.success) return validationError(response, 'INVALID_TEAM_MEMBER', 'Check the team member details.', parsed.error.issues.map(issue => ({ field: issue.path.join('.'), message: issue.message })))

  const { name, email, phone, password, role } = parsed.data
  const branchIds = parsed.data.branchIds ?? request.auth.branchIds
  if (branchIds.some(branchId => !request.auth.branchIds.includes(branchId))) {
    return response.status(403).json({ error: { code: 'BRANCH_FORBIDDEN', message: 'You cannot assign a team member to a branch you do not manage.' } })
  }

  try {
    const user = await User.create({
      businessId: request.auth.businessId,
      businessName: request.auth.businessName,
      email,
      phone,
      name,
      passwordHash: await bcrypt.hash(password, 12),
      role,
      permissions: permissionsForRole(role),
      branchIds,
    })
    await recordAuthEvent({ request, event: 'auth.team_member.created', user: request.auth, targetUserId: user._id, metadata: { role } })
    return response.status(201).json({ data: { user: safeUser(user) } })
  } catch (error) {
    if (error?.code === 11000) return response.status(409).json({ error: { code: 'ACCOUNT_EXISTS', message: 'An account with that email or phone number already exists.' } })
    throw error
  }
}

const resetRequestSchema = z.object({ identifier: z.string().trim().min(3).max(254) })
const resetCompleteSchema = resetRequestSchema.extend({ code: z.string().regex(/^\d{6}$/), password: passwordSchema })

function parseResetIdentifier(identifier) {
  if (identifier.includes('@')) {
    const parsed = emailSchema.safeParse(identifier)
    return parsed.success ? { channel: 'email', value: parsed.data } : null
  }
  const parsed = phoneSchema.safeParse(identifier)
  return parsed.success ? { channel: 'phone', value: parsed.data } : null
}

function hashResetCode(userId, code) {
  return createHmac('sha256', process.env.SESSION_SECRET).update(`${userId}:${code}`).digest()
}

export async function requestPasswordReset(request, response) {
  const parsed = resetRequestSchema.safeParse(request.body)
  const contact = parsed.success ? parseResetIdentifier(parsed.data.identifier) : null
  if (!contact) return validationError(response, 'INVALID_RESET_CONTACT', 'Enter the registered email address or an international phone number.')
  if (!isResetDeliveryConfigured(contact.channel)) {
    return response.status(503).json({ error: { code: 'RESET_DELIVERY_UNAVAILABLE', message: `Password reset by ${contact.channel} is not configured on this server.` } })
  }

  const user = await User.findOne({ [contact.channel === 'email' ? 'email' : 'phone']: contact.value, isActive: true })
  if (user) {
    await PasswordResetOtp.updateMany({ userId: user._id, channel: contact.channel, consumedAt: null }, { $set: { consumedAt: new Date() } })
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0')
    const otp = await PasswordResetOtp.create({
      userId: user._id,
      channel: contact.channel,
      codeHash: hashResetCode(user._id.toString(), code).toString('hex'),
      expiresAt: new Date(Date.now() + 10 * 60_000),
    })
    try {
      const destination = contact.channel === 'email' ? user.email : user.phone
      await deliverResetCode({ channel: contact.channel, destination, code })
    } catch {
      await PasswordResetOtp.deleteOne({ _id: otp._id })
      await recordAuthEvent({ request, event: 'auth.password_reset.delivery_failed', user, metadata: { channel: contact.channel } })
      response.set('Cache-Control', 'private, no-store')
      return response.status(503).json({ error: { code: 'RESET_DELIVERY_FAILED', message: 'We could not send the reset code. Check the server email settings and try again.' } })
    }
    await recordAuthEvent({ request, event: 'auth.password_reset.requested', user, metadata: { channel: contact.channel } })
  } else {
    await recordAuthEvent({ request, event: 'auth.password_reset.requested', email: contact.value, metadata: { channel: contact.channel, outcome: 'no_account' } })
  }

  response.set('Cache-Control', 'private, no-store')
  return response.status(202).json({ data: { message: 'If an active account matches that contact, a reset code has been sent.' } })
}

export async function confirmPasswordReset(request, response) {
  const parsed = resetCompleteSchema.safeParse(request.body)
  const contact = parsed.success ? parseResetIdentifier(parsed.data.identifier) : null
  if (!parsed.success || !contact) return validationError(response, 'INVALID_RESET_INPUT', 'Enter a valid contact, six-digit code, and password of at least 12 characters.')

  const user = await User.findOne({ [contact.channel === 'email' ? 'email' : 'phone']: contact.value, isActive: true })
  if (!user) return response.status(400).json({ error: { code: 'RESET_CODE_INVALID', message: 'The code is invalid or expired. Request a new code.' } })

  const otp = await PasswordResetOtp.findOne({ userId: user._id, channel: contact.channel, consumedAt: null, expiresAt: { $gt: new Date() } })
    .select('+codeHash')
    .sort({ createdAt: -1 })
  if (!otp || otp.attempts >= 5) return response.status(400).json({ error: { code: 'RESET_CODE_INVALID', message: 'The code is invalid or expired. Request a new code.' } })

  const expected = Buffer.from(otp.codeHash, 'hex')
  const provided = hashResetCode(user._id.toString(), parsed.data.code)
  if (expected.length !== provided.length || !timingSafeEqual(expected, provided)) {
    await PasswordResetOtp.updateOne({ _id: otp._id }, { $inc: { attempts: 1 } })
    await recordAuthEvent({ request, event: 'auth.password_reset.failed', user, metadata: { reason: 'invalid_code', attempts: otp.attempts + 1 } })
    return response.status(400).json({ error: { code: 'RESET_CODE_INVALID', message: 'The code is invalid or expired. Request a new code.' } })
  }

  const consumed = await PasswordResetOtp.updateOne({ _id: otp._id, consumedAt: null, expiresAt: { $gt: new Date() }, attempts: { $lt: 5 } }, { $set: { consumedAt: new Date() } })
  if (!consumed.modifiedCount) return response.status(400).json({ error: { code: 'RESET_CODE_INVALID', message: 'The code is invalid or expired. Request a new code.' } })

  const passwordHash = await bcrypt.hash(parsed.data.password, 12)
  await User.updateOne({ _id: user._id }, { $set: { passwordHash }, $inc: { authVersion: 1 } })
  await PasswordResetOtp.updateMany({ userId: user._id, consumedAt: null }, { $set: { consumedAt: new Date() } })
  await recordAuthEvent({ request, event: 'auth.password_reset.succeeded', user })
  response.set('Cache-Control', 'private, no-store')
  return response.json({ data: { message: 'Password reset complete. Sign in with your new password.' } })
}

