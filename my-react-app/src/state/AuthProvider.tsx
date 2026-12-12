import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { readStored, writeStored } from '../lib/storage'
import { AuthContext, type Session } from './auth'

// v2: sessions from the code sign-in (email or SMS). Older email-code sessions have another shape and are dropped.
const KEY = 'swahasree_session_v2'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(() => readStored<Session | null>(KEY, null))
  const [expiredEmail, setExpiredEmail] = useState<string | null>(null)
  const location = useLocation()
  const navigate = useNavigate()
  // Read when signing out, so signOut itself never changes (pages run it from effects).
  const latest = useRef({ session, pathname: location.pathname, navigate })
  latest.current = { session, pathname: location.pathname, navigate }

  const signIn = useCallback((next: Session) => {
    writeStored(KEY, next)
    latest.current.session = next
    setSession(next)
    setExpiredEmail(null)
  }, [])
  // Also used when the API says the token has expired (it lasts a day).
  const signOut = useCallback((reason?: 'expired') => {
    const { session: current, pathname, navigate: go } = latest.current
    // Nothing to expire when nobody is signed in: keep any message already showing.
    if (reason === 'expired' && !current) return
    // The email, or the number for an account opened with a mobile number: shown and prefilled at sign-in.
    setExpiredEmail(reason === 'expired' ? current?.customer.email ?? current?.customer.phone_number ?? null : null)
    writeStored(KEY, null)
    latest.current.session = null
    setSession(null)
    // Signing out by choice goes to the home page, except at checkout, where the shopper stays to
    // sign in with another account. An expired session stays put to sign in again.
    if (reason !== 'expired' && !pathname.startsWith('/checkout')) go('/', { replace: true })
  }, [])

  const value = useMemo(() => ({ session, expiredEmail, signIn, signOut }), [session, expiredEmail, signIn, signOut])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
