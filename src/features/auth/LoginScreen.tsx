import { useState, type FormEvent } from 'react'
import { Icon } from '../../components/ui/Icon'
import { confirmPasswordReset, requestPasswordReset, type RegistrationInput } from '../../services/api'

type LoginScreenProps = {
  onLogin: (email: string, password: string) => Promise<void>
  onRegister: (input: RegistrationInput) => Promise<void>
  notify: (message: string) => void
  toast: string
}

export function LoginScreen({ onLogin, onRegister, notify, toast }: LoginScreenProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [name, setName] = useState('')
  const [businessName, setBusinessName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [resetOpen, setResetOpen] = useState(false)
  const [resetStep, setResetStep] = useState<'request' | 'confirm'>('request')
  const [resetIdentifier, setResetIdentifier] = useState('')
  const [resetCode, setResetCode] = useState('')
  const [resetPassword, setResetPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitting(true)
    try {
      if (mode === 'register') await onRegister({ name, businessName, email, phone: phone || undefined, password })
      else await onLogin(email, password)
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Unable to sign in. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  async function submitReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitting(true)
    try {
      if (resetStep === 'request') {
        await requestPasswordReset(resetIdentifier)
        setResetStep('confirm')
        notify('If an active account matches that contact, a reset code has been sent.')
      } else {
        const result = await confirmPasswordReset(resetIdentifier, resetCode, resetPassword)
        setEmail(resetIdentifier.includes('@') ? resetIdentifier : '')
        setPassword('')
        setResetCode('')
        setResetPassword('')
        setResetOpen(false)
        setResetStep('request')
        notify(result.message)
      }
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Password reset could not be completed.')
    } finally {
      setSubmitting(false)
    }
  }

  return <main className="login-page">
    <div className="login-photo" role="img" aria-label="Fine gold jewellery in a display case">
      <div className="photo-caption"><span className="eyebrow">MADE FOR THE EXCEPTIONAL</span><h2>Every detail<br/>tells your story.</h2><p>One thoughtful workspace for the pieces your customers treasure.</p></div>
      <span className="photo-credit">CRAFTED WITH CARE · EST. 1986</span>
    </div>
    <div className="login-panel">
      <a className="brand login-brand" href="#home" onClick={event => event.preventDefault()}><span className="brand-gem">✳</span><span><b>JewelPro</b><small>JEWELLERY ERP</small></span></a>
      <div className="login-form">
        <span className="eyebrow gold">{resetOpen ? 'ACCOUNT RECOVERY' : mode === 'login' ? 'WELCOME BACK' : 'GET STARTED'}</span><h1>{resetOpen ? <>Reset your<br/>password.</> : mode === 'login' ? <>Sign in to your<br/>workspace.</> : <>Create your<br/>workspace.</>}</h1>
        <p className="login-description">{resetOpen ? resetStep === 'request' ? 'Choose the email address or phone number registered to your account.' : 'Enter the six-digit code and choose a new password.' : mode === 'login' ? 'Enter your details to access your business dashboard.' : 'Your account will be the first Admin for this business.'}</p>
        <form onSubmit={event => void (resetOpen ? submitReset(event) : submit(event))}>
          {resetOpen ? <>
            {resetStep === 'request' ? <>
              <label htmlFor="resetIdentifier">Registered email or phone</label>
              <input id="resetIdentifier" autoComplete="email" inputMode="text" placeholder="you@yourstore.com or +919876543210" value={resetIdentifier} onChange={event => setResetIdentifier(event.target.value)} required maxLength={254}/>
            </> : <>
              <label htmlFor="resetCode">Six-digit reset code</label>
              <input id="resetCode" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={resetCode} onChange={event => setResetCode(event.target.value)} required/>
              <label htmlFor="resetPassword">New password</label>
              <input id="resetPassword" type="password" autoComplete="new-password" placeholder="At least 12 characters" value={resetPassword} onChange={event => setResetPassword(event.target.value)} required minLength={12} maxLength={128}/>
            </>}
            <button className="button primary sign-in" type="submit" disabled={submitting}>{submitting ? 'Please wait…' : resetStep === 'request' ? 'Send reset code' : 'Reset password'} <Icon name="arrow" size={16}/></button>
          </> : <>
          {mode === 'register' && <>
            <label htmlFor="name">Your name</label>
            <input id="name" autoComplete="name" value={name} onChange={event => setName(event.target.value)} required minLength={2} maxLength={100}/>
            <label htmlFor="businessName">Business name</label>
            <input id="businessName" autoComplete="organization" value={businessName} onChange={event => setBusinessName(event.target.value)} required minLength={2} maxLength={120}/>
            <label htmlFor="phone">Phone number <span>(optional, include country code)</span></label>
            <input id="phone" type="tel" autoComplete="tel" placeholder="+919876543210" value={phone} onChange={event => setPhone(event.target.value)} pattern="\+[1-9][0-9]{7,14}"/>
          </>}
          <label htmlFor="email">Work email</label>
          <input id="email" type="email" autoComplete="username" placeholder="you@yourstore.com" value={email} onChange={event => setEmail(event.target.value)} required/>
          <div className="password-label"><label htmlFor="password">Password</label>{mode === 'login' && <button type="button" className="text-button" onClick={() => { setResetIdentifier(email); setResetOpen(true); setResetStep('request') }}>Forgot password?</button>}</div>
          <input id="password" type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} placeholder={mode === 'login' ? 'Enter your password' : 'At least 12 characters'} value={password} onChange={event => setPassword(event.target.value)} required minLength={mode === 'register' ? 12 : undefined} maxLength={128}/>
          <p className="login-description">Sessions are managed securely by your workspace.</p>
          <button className="button primary sign-in" type="submit" disabled={submitting}>{submitting ? (mode === 'login' ? 'Signing in…' : 'Creating workspace…') : (mode === 'login' ? 'Sign in' : 'Create workspace')} <Icon name="arrow" size={16}/></button>
          </>}
        </form>
        {resetOpen ? <button type="button" className="text-button" onClick={() => { setResetOpen(false); setResetStep('request'); setResetCode(''); setResetPassword('') }}>Back to sign in</button> : <button type="button" className="text-button" onClick={() => setMode(current => current === 'login' ? 'register' : 'login')}>{mode === 'login' ? 'New to JewelPro? Create a workspace' : 'Already have an account? Sign in'}</button>}
        <p className="secure-note"><span>◈</span> Protected with secure, server-managed sessions.</p>
      </div>
      <div className="login-footer"><span>© 2026 JewelPro</span><span>Need help? <a href="mailto:support@jewelpro.example">Contact support</a></span></div>
    </div>
    {toast&&<div className="toast" role="status">{toast}</div>}
  </main>
}
