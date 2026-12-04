import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { supabase, type Profile } from '../lib/supabase'

type AuthResult = { error: string | null; needsConfirmation?: boolean }

type AuthState = {
  enabled: boolean
  loading: boolean
  user: User | null
  profile: Profile | null
  /** true after the user opened a password-reset link: show the "set new password" form */
  recovering: boolean
  signUp: (name: string, email: string, password: string) => Promise<AuthResult>
  signIn: (email: string, password: string) => Promise<AuthResult>
  signOut: () => Promise<void>
  sendPasswordReset: (email: string) => Promise<AuthResult>
  setNewPassword: (password: string) => Promise<AuthResult>
  updateProfile: (changes: Partial<Pick<Profile, 'display_name' | 'permit'>>) => Promise<AuthResult>
}

const AuthContext = createContext<AuthState | null>(null)

// Friendlier wording for the most common Supabase auth errors
function friendly(message: string) {
  if (/invalid login credentials/i.test(message)) return 'Email or password is incorrect.'
  if (/email not confirmed/i.test(message)) return 'Please confirm your email first — check your inbox for the link.'
  if (/already registered/i.test(message)) return 'An account with this email already exists. Try logging in.'
  if (/rate limit/i.test(message)) return 'Too many attempts — please wait a minute and try again.'
  return message
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(!!supabase)
  const [recovering, setRecovering] = useState(false)

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setLoading(false)
    })
    // Don't await Supabase calls inside this callback (it can deadlock) — just store state.
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s)
      if (event === 'PASSWORD_RECOVERY') setRecovering(true)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  const userId = session?.user.id
  useEffect(() => {
    if (!supabase || !userId) return setProfile(null)
    let live = true
    supabase
      .from('profiles')
      .select('id, display_name, permit')
      .eq('id', userId)
      .single()
      .then(({ data }) => live && setProfile(data as Profile | null))
    return () => { live = false }
  }, [userId])

  const signUp = useCallback(async (name: string, email: string, password: string): Promise<AuthResult> => {
    if (!supabase) return { error: 'Accounts are not configured.' }
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { display_name: name.trim() }, emailRedirectTo: window.location.origin },
    })
    if (error) return { error: friendly(error.message) }
    // With email confirmation on, Supabase returns no session until the link is clicked
    return { error: null, needsConfirmation: !data.session }
  }, [])

  const signIn = useCallback(async (email: string, password: string): Promise<AuthResult> => {
    if (!supabase) return { error: 'Accounts are not configured.' }
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    return { error: error ? friendly(error.message) : null }
  }, [])

  const signOut = useCallback(async () => {
    await supabase?.auth.signOut()
    setRecovering(false)
  }, [])

  const sendPasswordReset = useCallback(async (email: string): Promise<AuthResult> => {
    if (!supabase) return { error: 'Accounts are not configured.' }
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin })
    return { error: error ? friendly(error.message) : null }
  }, [])

  const setNewPassword = useCallback(async (password: string): Promise<AuthResult> => {
    if (!supabase) return { error: 'Accounts are not configured.' }
    const { error } = await supabase.auth.updateUser({ password })
    if (!error) setRecovering(false)
    return { error: error ? friendly(error.message) : null }
  }, [])

  const updateProfile = useCallback(
    async (changes: Partial<Pick<Profile, 'display_name' | 'permit'>>): Promise<AuthResult> => {
      if (!supabase || !userId) return { error: 'Not logged in.' }
      setProfile((p) => (p ? { ...p, ...changes } : p)) // optimistic
      const { error } = await supabase.from('profiles').update(changes).eq('id', userId)
      return { error: error?.message ?? null }
    },
    [userId],
  )

  const value = useMemo<AuthState>(
    () => ({
      enabled: !!supabase,
      loading,
      user: session?.user ?? null,
      profile,
      recovering,
      signUp,
      signIn,
      signOut,
      sendPasswordReset,
      setNewPassword,
      updateProfile,
    }),
    [loading, session, profile, recovering, signUp, signIn, signOut, sendPasswordReset, setNewPassword, updateProfile],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
