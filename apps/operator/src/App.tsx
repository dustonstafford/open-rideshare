import { useEffect, useState, type ReactNode } from 'react'
import { operator } from '../../web/operator.config'
import type { OperatorRole, PrivilegedAction } from './access'
import { Dashboard, dashboardPage } from './dashboard'
import { demoBanner, riderAndDriverLinks } from './demo'
import { ConfigScreen, DeniedScreen, demoEnrollment, EnrollScreen, LoginScreen } from './gate'
import { commitPrivileged, createSupabaseAuth, readLiveSession, type LiveSession } from './supabaseAuth'
import {
  decideOperatorDispute,
  demoOperatorPayments,
  emptyOperatorPayments,
  readOperatorPayments,
  type OperatorPaymentsView,
} from './payments'
import { defaultPilotSettings, readPilotSettings, writePilotSwitch, type PilotSettings } from './pilotSettings'

const demo = import.meta.env.VITE_DEMO === 'true'

export type Preview = 'login' | 'enroll' | 'support' | 'admin' | 'denied'

export function previewFromLocation(search: string, demoBuild: boolean): Preview | null {
  if (!demoBuild) return null
  const screen = new URLSearchParams(search).get('screen')
  if (screen === 'login' || screen === 'enroll' || screen === 'support' || screen === 'admin' || screen === 'denied') {
    return screen
  }
  return null
}

type Step = 'login' | 'check-email' | 'denied' | 'enroll' | 'challenge' | 'config' | 'desk'

export function OperatorApp({ preview = null }: { preview?: Preview | null }) {
  const configured = Boolean(operator.auth.supabaseUrl && operator.auth.supabaseAnonKey)
  const [step, setStep] = useState<Step>(!demo && !configured ? 'config' : 'login')
  const [role, setRole] = useState<OperatorRole>('operator_admin')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [factorId, setFactorId] = useState<string | null>(null)
  const [enrollment, setEnrollment] = useState(demoEnrollment)
  const [payments, setPayments] = useState<OperatorPaymentsView>(demo ? demoOperatorPayments : emptyOperatorPayments)
  const [pilotSettings, setPilotSettings] = useState<PilotSettings>(defaultPilotSettings)
  const links = riderAndDriverLinks(import.meta.env.BASE_URL, window.location.origin)

  useEffect(() => {
    if (demo || !configured || step !== 'desk') return
    let cancel = false
    void (async () => {
      const { createClient } = await import('@supabase/supabase-js')
      const client = createClient(operator.auth.supabaseUrl, operator.auth.supabaseAnonKey)
      try {
        const view = await readOperatorPayments(client as never)
        if (!cancel) setPayments(view)
        const settings = await readPilotSettings(client as never)
        if (!cancel) setPilotSettings(settings)
      } catch {
        if (!cancel) setPayments(emptyOperatorPayments)
      }
    })()
    return () => {
      cancel = true
    }
  }, [configured, step])

  useEffect(() => {
    if (demo || preview || !configured) return
    let cancel = false
    void (async () => {
      const auth = await createSupabaseAuth(operator.auth.supabaseUrl, operator.auth.supabaseAnonKey, operator.auth.googleClientId)
      const session = await readLiveSession(auth.client)
      if (cancel) return
      applySession(session, {
        setRole,
        setStep,
        setFactorId,
        setEnrollment,
        enroll: () => auth.enroll(),
      })
    })()
    return () => {
      cancel = true
    }
  }, [configured, preview])

  async function onGoogle() {
    if (demo) {
      setRole('operator_admin')
      setEnrollment(demoEnrollment())
      setStep('enroll')
      return
    }
    setBusy(true)
    try {
      const auth = await createSupabaseAuth(operator.auth.supabaseUrl, operator.auth.supabaseAnonKey, operator.auth.googleClientId)
      await auth.signInWithGoogle()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Google sign-in failed')
    } finally {
      setBusy(false)
    }
  }

  async function onEmail(email: string) {
    if (demo) {
      setRole(email.toLowerCase().includes('support') ? 'operator_support' : 'operator_admin')
      setEnrollment(demoEnrollment())
      setStep('enroll')
      return
    }
    setBusy(true)
    try {
      const auth = await createSupabaseAuth(operator.auth.supabaseUrl, operator.auth.supabaseAnonKey, operator.auth.googleClientId)
      await auth.signInWithEmail(email)
      setStep('check-email')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Email sign-in failed')
    } finally {
      setBusy(false)
    }
  }

  async function onVerify(code: string) {
    if (demo) {
      setStep('desk')
      return
    }
    setBusy(true)
    try {
      const auth = await createSupabaseAuth(operator.auth.supabaseUrl, operator.auth.supabaseAnonKey, operator.auth.googleClientId)
      const id = factorId ?? (await auth.enroll()).factorId
      await auth.verify(id, code)
      const session = await readLiveSession(auth.client)
      if (session?.step === 'desk' && session.role) {
        setRole(session.role)
        setStep('desk')
      } else {
        setError('The code was not accepted.')
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The code was not accepted.')
    } finally {
      setBusy(false)
    }
  }

  const desk = preview === 'support' || preview === 'admin' || step === 'desk'
  let body: ReactNode
  if (preview === 'login') body = <LoginScreen appName={operator.appName} busy={false} error={null} onGoogle={() => undefined} onEmail={() => undefined} />
  else if (preview === 'enroll') {
    const sample = demoEnrollment()
    body = <EnrollScreen demo secret={sample.secret} qr={sample.qr} onVerify={() => undefined} />
  } else if (preview === 'denied') body = <DeniedScreen onSignOut={() => undefined} />
  else if (preview === 'support') body = <Dashboard role="operator_support" initialPage="rates" />
  else if (preview === 'admin') body = <Dashboard role="operator_admin" initialPage={dashboardPage(new URLSearchParams(window.location.search).get('page'))} pilotSettings={defaultPilotSettings} />
  else if (step === 'config') body = <ConfigScreen />
  else if (step === 'denied') body = <DeniedScreen onSignOut={() => setStep('login')} />
  else if (step === 'check-email') {
    body = (
      <section className="gate-card" data-ready="true">
        <h1>Check your email</h1>
        <p className="lede">The sign-in link uses the same Supabase project as the rider app. Open it on this device, then enter the authenticator code.</p>
      </section>
    )
  } else if (step === 'enroll' || step === 'challenge') {
    body = (
      <EnrollScreen
        demo={demo}
        firstLogin={step === 'enroll'}
        secret={enrollment.secret}
        qr={enrollment.qr}
        onVerify={(value) => void onVerify(value)}
      />
    )
  } else if (step === 'desk') {
    body = (
      <Dashboard
        role={role}
        payments={demo ? demoOperatorPayments : payments}
        pilotSettings={demo ? undefined : pilotSettings}
        onPilotChange={
          demo || !configured
            ? undefined
            : async (change) => {
                const { createClient } = await import('@supabase/supabase-js')
                const client = createClient(operator.auth.supabaseUrl, operator.auth.supabaseAnonKey)
                const next = await writePilotSwitch(client as never, change)
                setPilotSettings(next)
                return next
              }
        }
        onPersist={
          demo || !configured
            ? undefined
            : (action: PrivilegedAction) =>
                commitPrivileged(operator.auth.supabaseUrl, operator.auth.supabaseAnonKey, action, 90)
        }
        onDecideDispute={
          demo || !configured
            ? undefined
            : async (disputeId, finding, reason) => {
                const { createClient } = await import('@supabase/supabase-js')
                const client = createClient(operator.auth.supabaseUrl, operator.auth.supabaseAnonKey)
                await decideOperatorDispute(client as never, disputeId, finding, reason)
                setPayments(await readOperatorPayments(client as never))
              }
        }
      />
    )
  }
  else body = <LoginScreen appName={operator.appName} busy={busy} error={error} onGoogle={() => void onGoogle()} onEmail={(email) => void onEmail(email)} />

  return (
    <div className={desk ? 'app' : 'app gate'}>
      {demo && (
        <div className="demo-banner">
          <p>{demoBanner}</p>
          <nav aria-label="Demo role">
            <a href={links.rider}>Rider</a>
            <a href={links.driver}>Driver</a>
            <a href={import.meta.env.BASE_URL} aria-current="page">
              Operator
            </a>
          </nav>
        </div>
      )}
      {body}
    </div>
  )
}

async function applySession(
  session: LiveSession | null,
  actions: {
    setRole: (role: OperatorRole) => void
    setStep: (step: Step) => void
    setFactorId: (id: string) => void
    setEnrollment: (value: { secret: string; qr: string }) => void
    enroll: () => Promise<{ factorId: string; qr: string; secret: string }>
  },
) {
  if (!session) return
  if (session.step === 'desk' && session.role) {
    actions.setRole(session.role)
    actions.setStep('desk')
    return
  }
  if (session.step === 'denied') {
    actions.setStep('denied')
    return
  }
  if (session.step === 'challenge' && session.factorId) {
    actions.setFactorId(session.factorId)
    actions.setStep('challenge')
    return
  }
  const enrolled = await actions.enroll()
  actions.setFactorId(enrolled.factorId)
  actions.setEnrollment({ secret: enrolled.secret, qr: enrolled.qr })
  actions.setStep('enroll')
}
