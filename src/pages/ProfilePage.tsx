import { useState, type FormEvent } from 'react'
import { Eye, EyeOff, KeyRound, LogOut, Mail, User } from 'lucide-react'
import { useAuth } from '../auth/AuthProvider'
import { PERMITS, type PermitFilter, type PermitType } from '../parking'

type Props = {
  permit: PermitFilter
  onPermit: (p: PermitFilter) => void
  savedCount: number
  notice?: string | null
}

export default function ProfilePage({ permit, onPermit, savedCount, notice }: Props) {
  const auth = useAuth()

  if (!auth.enabled) {
    return <div className="page"><h2 className="page-title">Profile</h2><p className="notice">Accounts aren’t configured (missing Supabase settings in .env.local).</p></div>
  }
  if (auth.loading) return <div className="page"><p className="muted">Loading…</p></div>
  if (auth.recovering) return <div className="page"><NewPasswordForm /></div>
  if (!auth.user) return <div className="page"><AuthForms notice={notice} /></div>

  const name = auth.profile?.display_name || auth.user.email?.split('@')[0] || 'Tiger'
  return (
    <div className="page">
      <h2 className="page-title">Profile</h2>
      <div className="profile-card">
        <span className="avatar big">{initials(name)}</span>
        <div>
          <strong>{name}</strong>
          <small>{auth.user.email}</small>
        </div>
      </div>

      <section className="settings">
        <label className="field">
          <span>My parking permit</span>
          <select value={permit} onChange={(e) => onPermit(e.target.value as PermitFilter)}>
            <option value="all">No preference (show all lots)</option>
            {(Object.keys(PERMITS) as PermitType[]).map((p) => (
              <option key={p} value={p}>{p === 'visitor' ? 'Visitor (no permit)' : PERMITS[p].label}</option>
            ))}
          </select>
          <small className="muted">Used for “Parking nearby” and the parking map. Saved to your account.</small>
        </label>
        <p className="muted">{savedCount} saved place{savedCount === 1 ? '' : 's'}</p>
      </section>

      <button className="btn ghost wide" onClick={auth.signOut}><LogOut size={16} /> Log out</button>
    </div>
  )
}

export const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || '?'

function PasswordInput({ value, onChange, autoComplete }: { value: string; onChange: (v: string) => void; autoComplete: string }) {
  const [show, setShow] = useState(false)
  return (
    <div className="input-wrap">
      <KeyRound size={16} className="input-icon" />
      <input type={show ? 'text' : 'password'} value={value} onChange={(e) => onChange(e.target.value)} autoComplete={autoComplete} required minLength={8} placeholder="At least 8 characters" />
      <button type="button" className="input-action" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'}>
        {show ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
    </div>
  )
}

function AuthForms({ notice }: { notice?: string | null }) {
  const auth = useAuth()
  const [mode, setMode] = useState<'login' | 'signup' | 'forgot'>('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    setInfo(null)
    if (mode === 'login') {
      const r = await auth.signIn(email.trim(), password)
      setError(r.error)
    } else if (mode === 'signup') {
      const r = await auth.signUp(name, email.trim(), password)
      if (r.error) setError(r.error)
      else if (r.needsConfirmation) setInfo(`Almost there! We sent a confirmation link to ${email.trim()}. Open it, then come back and log in.`)
    } else {
      const r = await auth.sendPasswordReset(email.trim())
      if (r.error) setError(r.error)
      else setInfo('If that email has an account, a reset link is on its way.')
    }
    setBusy(false)
  }

  const switchTo = (m: typeof mode) => { setMode(m); setError(null); setInfo(null) }

  return (
    <div className="auth">
      <div className="auth-hero">
        <span className="logo big" aria-hidden>U</span>
        <h2>{mode === 'signup' ? 'Create your account' : mode === 'forgot' ? 'Reset your password' : 'Welcome back'}</h2>
        <p className="muted">{mode === 'signup' ? 'Save places, sync your parking permit and see recent trips.' : mode === 'forgot' ? 'We’ll email you a link to choose a new password.' : 'Log in to see your saved places.'}</p>
      </div>
      {notice && <p className="notice">{notice}</p>}

      {mode !== 'forgot' && (
        <div className="segmented" role="tablist">
          <button role="tab" aria-selected={mode === 'login'} className={mode === 'login' ? 'on' : ''} onClick={() => switchTo('login')}>Log in</button>
          <button role="tab" aria-selected={mode === 'signup'} className={mode === 'signup' ? 'on' : ''} onClick={() => switchTo('signup')}>Sign up</button>
        </div>
      )}

      <form onSubmit={submit} className="form">
        {mode === 'signup' && (
          <label className="field">
            <span>Name</span>
            <div className="input-wrap">
              <User size={16} className="input-icon" />
              <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required maxLength={80} placeholder="Your name" />
            </div>
          </label>
        )}
        <label className="field">
          <span>Email</span>
          <div className="input-wrap">
            <Mail size={16} className="input-icon" />
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required placeholder="you@memphis.edu" />
          </div>
        </label>
        {mode !== 'forgot' && (
          <label className="field">
            <span>Password</span>
            <PasswordInput value={password} onChange={setPassword} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} />
          </label>
        )}
        {error && <p className="form-error" role="alert">{error}</p>}
        {info && <p className="form-info" role="status">{info}</p>}
        <button className="btn primary wide" disabled={busy}>
          {busy ? 'Please wait…' : mode === 'login' ? 'Log in' : mode === 'signup' ? 'Create account' : 'Send reset link'}
        </button>
      </form>

      <div className="auth-links">
        {mode === 'login' && <button className="link" onClick={() => switchTo('forgot')}>Forgot password?</button>}
        {mode === 'forgot' && <button className="link" onClick={() => switchTo('login')}>Back to log in</button>}
      </div>
    </div>
  )
}

function NewPasswordForm() {
  const auth = useAuth()
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    const r = await auth.setNewPassword(password)
    setError(r.error)
    setBusy(false)
  }
  return (
    <form onSubmit={submit} className="form">
      <h2 className="page-title">Choose a new password</h2>
      <label className="field"><span>New password</span><PasswordInput value={password} onChange={setPassword} autoComplete="new-password" /></label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="btn primary wide" disabled={busy}>{busy ? 'Saving…' : 'Save password'}</button>
    </form>
  )
}
