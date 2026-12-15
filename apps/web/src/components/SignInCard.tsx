import { useState } from 'react'
import { validEmail } from '../domain/share'
import { PrimaryButton } from './PrimaryButton'

export function SignInCard({
  appName,
  logo,
  description,
  termsUrl,
  privacyUrl,
  busy,
  error,
  notice,
  onGoogle,
  onEmail,
}: {
  appName: string
  logo: string
  description: string
  termsUrl: string
  privacyUrl: string
  busy: boolean
  error: string | null
  notice?: string | null
  onGoogle: () => void
  onEmail: (email: string) => void
}) {
  const [email, setEmail] = useState('')
  const [localError, setLocalError] = useState<string | null>(null)
  const legal = Boolean(termsUrl || privacyUrl)
  return (
    <section className="sheet" aria-labelledby="signin-title">
      <img className="brand-mark" src={logo} alt="" />
      <h1 id="signin-title">{appName}</h1>
      <p className="lede">{description}</p>
      <button type="button" className="btn-google" onClick={onGoogle} disabled={busy}>
        <span className="g-mark" aria-hidden="true">
          G
        </span>
        Continue with Google
      </button>
      <p className="or">or</p>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          if (!validEmail(email)) {
            setLocalError('Enter an email address.')
            return
          }
          setLocalError(null)
          onEmail(email.trim())
        }}
      >
        <label className="search">
          <span className="sr-only">Email</span>
          <input
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="Email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </label>
        <PrimaryButton type="submit" disabled={busy}>
          Continue with email
        </PrimaryButton>
      </form>
      {(localError || error) && (
        <p className="note warn" role="alert">
          {localError || error}
        </p>
      )}
      {notice && !localError && !error && (
        <p className="note" role="status">
          {notice}
        </p>
      )}
      {legal && (
        <p className="fine">
          By continuing you agree to the{' '}
          {termsUrl && (
            <a href={termsUrl} target="_blank" rel="noreferrer">
              Terms
            </a>
          )}
          {termsUrl && privacyUrl && ' and '}
          {privacyUrl && (
            <a href={privacyUrl} target="_blank" rel="noreferrer">
              Privacy policy
            </a>
          )}
          .
        </p>
      )}
    </section>
  )
}
