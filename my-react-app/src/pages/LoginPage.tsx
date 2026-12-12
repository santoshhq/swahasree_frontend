import { useEffect } from 'react'
import { Navigate, useLocation } from 'react-router'
import { useAuth } from '../state/auth'
import { useSignIn } from '../state/signIn'
import { usePageMeta } from '../lib/seo'

// Old links and bookmarks to /login: open the sign-in panel over the home page, and once signed in
// go on to where the link asked (else the orders).
export function LoginPage() {
  usePageMeta({ title: 'Sign in', noindex: true })
  const { session } = useAuth()
  const { openSignIn } = useSignIn()
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/account'

  useEffect(() => {
    if (!session) openSignIn({ from })
    // Once, when the link is opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return <Navigate to={session ? from : '/'} replace />
}
