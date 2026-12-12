import { useState, type ReactNode } from 'react'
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

  const signIn = (next: Session) => {
    writeStored(KEY, next)
    setSession(next)
    setExpiredEmail(null)
  }
  // Also used when the API says the token has expired (it lasts a day).
  const signOut = (reason?: 'expired') => {
    // The email, or the number for an account opened with a mobile number: shown and prefilled at sign-in.
    setExpiredEmail(reason === 'expired' ? session?.customer.email ?? session?.customer.phone_number ?? null : null)
    writeStored(KEY, null)
    setSession(null)
    // Signing out by choice goes to the home page, except at checkout ("Not you?"), where the
    // shopper stays to sign in with another account. An expired session stays put to sign in again.
    if (reason !== 'expired' && !location.pathname.startsWith('/checkout')) navigate('/', { replace: true })
  }

  return <AuthContext.Provider value={{ session, expiredEmail, signIn, signOut }}>{children}</AuthContext.Provider>
}
