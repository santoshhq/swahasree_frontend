import { useEffect, useId, useRef, useState, type MouseEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import type { CustomerSignInResult } from '../lib/api'
import { BRAND_LOGO, BRAND_LOGO_SIZE, BRAND_NAME } from '../lib/brand'
import { money, plural } from '../lib/format'
import { useAuth } from '../state/auth'
import { useCart } from '../state/cart'
import type { SignInOptions } from '../state/signIn'
import { CodeSignIn } from './CodeSignIn'
import { BackIcon, CartIcon, CloseIcon } from './Icons'

// The native dialog keeps focus inside the panel and restores it when the shopper closes it.
// Sign-in: a one-time code to a mobile number or email (CodeSignIn). Both reach the same account,
// and a first sign-in creates it.
export function SignInDialog({ open, purpose, from, onClose }: {
  open: boolean
  purpose?: SignInOptions['purpose']
  // Where to land once signed in; by default, back on this page.
  from?: string
  onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const titleId = useId()
  const leadId = useId()
  const { expiredEmail, signIn } = useAuth()
  const navigate = useNavigate()
  const { items, subtotal } = useCart()
  const checkout = purpose === 'checkout'
  // The intro line only on the first screen: the code and profile screens say what to do themselves.
  const [firstStep, setFirstStep] = useState(true)
  const cartCount = items.filter((i) => !i.unavailable).reduce((n, i) => n + i.quantity, 0)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) {
      dialog.showModal()
      // Start on the heading, not the close button (no focus ring on open, no phone keyboard popping up).
      titleRef.current?.focus()
    } else if (!open && dialog.open) dialog.close()
  }, [open])

  // Signed in: no page change needed, unless the panel was opened on the way to another page.
  const signedIn = (result: CustomerSignInResult) => {
    signIn({ token: result.access_token, customer: result.customer })
    onClose()
    if (from) navigate(from, { replace: true })
  }

  // The panel fills the drawer, so a click on the <dialog> itself is a click on the dimmed page.
  const onClick = (e: MouseEvent<HTMLDialogElement>) => {
    if (e.target === e.currentTarget) onClose()
  }

  return (
    <dialog ref={ref} className="signin-dialog" aria-labelledby={titleId} aria-describedby={firstStep ? leadId : undefined} onClose={onClose} onClick={onClick}>
      <div className="signin-dialog__panel">
        <header className="signin-dialog__header">
          <img className="signin-dialog__logo" src={BRAND_LOGO} alt={BRAND_NAME} {...BRAND_LOGO_SIZE} />
          <button type="button" className="signin-dialog__close" aria-label="Close sign-in" onClick={onClose}>
            <CloseIcon size={20} />
          </button>
        </header>

        <div className="signin-dialog__body">
          <div className="signin-dialog__intro">
            <h2 id={titleId} ref={titleRef} tabIndex={-1} className="signin-dialog__title">
              {checkout ? 'Sign in to check out' : `Welcome to ${BRAND_NAME}`}
            </h2>
            {firstStep && (
              <p id={leadId} className="signin-dialog__lead">
                {checkout
                  ? 'Your cart is saved. Sign in to continue to delivery and payment.'
                  : 'Sign in with your mobile number or email to continue shopping.'}
              </p>
            )}
          </div>

          {checkout && cartCount > 0 && (
            <p className="signin-dialog__cart">
              <CartIcon size={16} />
              <span>{plural(cartCount, 'item')} in your cart</span>
              <strong>{money(subtotal)}</strong>
            </p>
          )}

          {expiredEmail && (
            <p className="signin-dialog__expired" role="status">
              Your session for <strong>{expiredEmail}</strong> has expired. Please sign in again.
            </p>
          )}

          <div className="signin-dialog__actions">
            <CodeSignIn initialIdentifier={expiredEmail} onSignedIn={signedIn}
              onStepChange={(step) => setFirstStep(step === 'identifier')} />
          </div>

          <p className="signin-dialog__note">
            No password needed. Read our{' '}
            <Link to="/privacy-policy" onClick={onClose}>Privacy Policy</Link>.
          </p>
        </div>

        <footer className="signin-dialog__footer">
          {checkout ? (
            <Link to="/cart" className="signin-dialog__continue" onClick={onClose}><BackIcon size={16} /> Back to cart</Link>
          ) : (
            <button type="button" className="signin-dialog__continue" onClick={onClose}><BackIcon size={16} /> Continue shopping</button>
          )}
        </footer>
      </div>
    </dialog>
  )
}
