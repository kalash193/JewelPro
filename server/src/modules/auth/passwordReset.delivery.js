import nodemailer from 'nodemailer'
import { env } from '../../config/env.js'

let gmailTransporter

export function isResetDeliveryConfigured(channel) {
  if (channel === 'email') return Boolean(env.EMAIL_USER && env.EMAIL_APP_PASSWORD)
  return Boolean(env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_FROM_NUMBER)
}

function getGmailTransporter() {
  if (!isResetDeliveryConfigured('email')) throw new Error('Gmail SMTP is not configured.')
  gmailTransporter ??= nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    auth: { user: env.EMAIL_USER, pass: env.EMAIL_APP_PASSWORD.replace(/\s+/g, '') },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
    logger: false,
    debug: false,
  })
  return gmailTransporter
}

export async function sendPasswordResetEmail({ to, code }) {
  await getGmailTransporter().sendMail({
    from: env.EMAIL_USER,
    to,
    subject: 'Your JewelPro password reset code',
    text: `Your JewelPro password reset code is ${code}. It expires in 10 minutes. If you did not request this code, ignore this email.`,
  })
}

export async function deliverResetCode({ channel, destination, code }) {
  if (channel === 'email') {
    return sendPasswordResetEmail({ to: destination, code })
  }

  const form = new URLSearchParams({
    To: destination,
    From: env.TWILIO_FROM_NUMBER,
    Body: `Your JewelPro password reset code is ${code}. It expires in 10 minutes. Do not share this code.`,
  })
  const credentials = Buffer.from(`${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`).toString('base64')
  const result = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_ACCOUNT_SID}/Messages.json`, {
    method: 'POST',
    headers: { Authorization: `Basic ${credentials}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form,
    signal: AbortSignal.timeout(10_000),
  })
  if (!result.ok) throw new Error(`SMS delivery failed (${result.status}).`)
}
