import { useEffect, useState } from 'react'
import { GOOGLE_CLIENT_ID, startGoogleSignIn } from '../lib/google'

type Props = {
  // Google's wording on the button: "Continue with Google" or "Sign in with Google".
  text?: 'continue_with' | 'signin_with'
  // Where to land once signed in; by default, back on this page.
  returnTo?: string
}

// Google sends the shopper back to /login after the account chooser.
export function GoogleSignInButton({ text = 'continue_with', returnTo }: Props) {
  const [leaving, setLeaving] = useState(false)

  // Back from Google with the browser's back button: the page can come back from the cache as it
  // was left, so the button is made usable again.
  useEffect(() => {
    const reset = (e: PageTransitionEvent) => { if (e.persisted) setLeaving(false) }
    window.addEventListener('pageshow', reset)
    return () => window.removeEventListener('pageshow', reset)
  }, [])

  if (!GOOGLE_CLIENT_ID) {
    return <p className="notice notice--warn" role="alert">Google sign-in is temporarily unavailable. Please try again later.</p>
  }

  const go = () => {
    setLeaving(true)
    startGoogleSignIn(returnTo ?? `${window.location.pathname}${window.location.search}`)
  }

  return (
    <button type="button" className="google-signin" onClick={go} disabled={leaving} aria-busy={leaving || undefined}>
      <img src="/brand/google-g.png" alt="" width={18} height={18} />
      <span>{leaving ? 'Opening Google…' : text === 'signin_with' ? 'Sign in with Google' : 'Continue with Google'}</span>
      {leaving && <span className="google-signin__spinner" aria-hidden />}
    </button>
  )
}
