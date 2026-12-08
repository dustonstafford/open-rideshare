import { useState } from 'react'
import { demoQrSvg, demoTotpSecret } from './demoQr'

export function LoginScreen({
  appName,
  busy,
  error,
  onGoogle,
  onEmail,
}: {
  appName: string
  busy: boolean
  error: string | null
  onGoogle: () => void
  onEmail: (email: string) => void
}) {
  const [email, setEmail] = useState('')
  const [localError, setLocalError] = useState<string | null>(null)
  return (
    <section className="gate-card" aria-labelledby="ops-login-title" data-ready="true">
      <p className="eyebrow">Operator</p>
      <h1 id="ops-login-title">{appName}</h1>
      <p className="lede">
        Sign in with the same account as the rider app. Only an operator admin or operator support role can
        continue, and every session needs an authenticator code.
      </p>
      <button type="button" className="btn-google" onClick={onGoogle} disabled={busy}>
        Continue with Google
      </button>
      <p className="or">or</p>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          if (!email.includes('@')) {
            setLocalError('Enter an email address.')
            return
          }
          setLocalError(null)
          onEmail(email.trim())
        }}
      >
        <label>
          Email
          <input
            type="email"
            autoComplete="username"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </label>
        <button type="submit" className="btn-primary" disabled={busy}>
          Continue with email
        </button>
      </form>
      {(localError || error) && (
        <p className="warn" role="alert">
          {localError || error}
        </p>
      )}
    </section>
  )
}

export function EnrollScreen({
  demo,
  secret,
  qr,
  firstLogin = true,
  onVerify,
}: {
  demo: boolean
  secret: string
  qr: string
  firstLogin?: boolean
  onVerify: (code: string) => void
}) {
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  return (
    <section className="gate-card" aria-labelledby="ops-mfa-title" data-ready="true">
      <p className="eyebrow">Authenticator</p>
      <h1 id="ops-mfa-title">{firstLogin ? 'Set up an authenticator' : 'Enter your authenticator code'}</h1>
      <p className="lede">
        {firstLogin
          ? 'This is the first sign-in on this account. Every operator session needs a six-digit code from an authenticator app. The factor is Supabase TOTP, and the session has to reach aal2.'
          : 'This session is still aal1. Enter the six-digit code from the authenticator app to reach aal2.'}
      </p>
      {firstLogin && <img className="qr" src={qr.startsWith('<svg') ? `data:image/svg+xml,${encodeURIComponent(qr)}` : qr} alt="Authenticator setup code" />}
      {firstLogin && (
        <p className="secret">
          Manual key <code>{secret}</code>
        </p>
      )}
      {demo && <p className="fine">Demo only. Any six digits continue. Nothing is enrolled with Supabase.</p>}
      <form
        onSubmit={(event) => {
          event.preventDefault()
          if (!/^\d{6}$/.test(code)) {
            setError('Enter the six-digit code.')
            return
          }
          setError(null)
          onVerify(code)
        }}
      >
        <label>
          Six-digit code
          <input
            inputMode="numeric"
            autoComplete="one-time-code"
            value={code}
            onChange={(event) => setCode(event.target.value)}
          />
        </label>
        <button type="submit" className="btn-primary">
          Confirm code
        </button>
      </form>
      {error && (
        <p className="warn" role="alert">
          {error}
        </p>
      )}
    </section>
  )
}

export function DeniedScreen({ onSignOut }: { onSignOut: () => void }) {
  return (
    <section className="gate-card" aria-labelledby="ops-denied-title" data-ready="true">
      <h1 id="ops-denied-title">This account is not an operator</h1>
      <p className="lede">
        The server role claim is missing. An admin sets operator_admin or operator_support on the account. A
        rider or driver sign-in does not open this app.
      </p>
      <button type="button" className="btn-primary" onClick={onSignOut}>
        Sign out
      </button>
    </section>
  )
}

export function ConfigScreen() {
  return (
    <section className="gate-card" aria-labelledby="ops-config-title" data-ready="true">
      <h1 id="ops-config-title">Sign-in is not configured</h1>
      <p className="lede">
        Add auth.supabaseUrl and auth.supabaseAnonKey in operator.config.ts, then rebuild. The anon key is
        public. The service-role key stays off this file.
      </p>
    </section>
  )
}

export function demoEnrollment() {
  return { secret: demoTotpSecret, qr: demoQrSvg(demoTotpSecret) }
}
