import { useEffect, useId, useRef, type MouseEvent } from 'react'
import { Link } from 'react-router'
import { BRAND_LOGO, BRAND_LOGO_SIZE, BRAND_NAME } from '../lib/brand'
import { money, plural } from '../lib/format'
import { useAuth } from '../state/auth'
import { useCart } from '../state/cart'
import type { SignInOptions } from '../state/signIn'
import { GoogleSignInButton } from './GoogleSignInButton'
import { CartIcon, CloseIcon, GiftIcon, PinIcon, TruckIcon } from './Icons'

// A panel that slides in from the right, like the menu drawer. The native dialog keeps focus
// inside it and restores focus when the shopper closes it.
export function SignInDialog({ open, purpose, from, onClose }: {
  open: boolean
  purpose?: SignInOptions['purpose']
  // Where to land once signed in; by default, back on this page.
  from?: string
  onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const leadId = useId()
  const { expiredEmail } = useAuth()
  const { items, subtotal } = useCart()
  const checkout = purpose === 'checkout'
  const cartCount = items.filter((i) => !i.unavailable).reduce((n, i) => n + i.quantity, 0)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    else if (!open && dialog.open) dialog.close()
  }, [open])

  // The panel fills the drawer, so a click on the <dialog> itself is a click on the dimmed page.
  const onClick = (e: MouseEvent<HTMLDialogElement>) => {
    if (e.target === e.currentTarget) onClose()
  }

  return (
    <dialog ref={ref} className="signin-dialog" aria-labelledby={titleId} aria-describedby={leadId} onClose={onClose} onClick={onClick}>
      <div className="signin-dialog__panel">
        <header className="signin-dialog__header">
          <img className="signin-dialog__logo" src={BRAND_LOGO} alt="" {...BRAND_LOGO_SIZE} />
          <button type="button" className="signin-dialog__close" aria-label="Close sign-in" onClick={onClose}>
            <CloseIcon size={20} />
          </button>
        </header>

        <div className="signin-dialog__body">
          <div className="signin-dialog__intro">
            <p className="signin-dialog__eyebrow">{checkout ? 'Checkout' : 'My account'}</p>
            <h2 id={titleId} className="signin-dialog__title">
              {checkout ? 'Sign in to resume checkout' : `Sign in to ${BRAND_NAME}`}
            </h2>
            <p id={leadId} className="signin-dialog__lead">
              {checkout
                ? 'Your cart is saved. Sign in to choose delivery and payment.'
                : 'Use your Google account to sign in, or to create an account in one step.'}
            </p>
          </div>

          {checkout && cartCount > 0 && (
            <p className="signin-dialog__cart">
              <CartIcon size={16} />
              <span>{plural(cartCount, 'item')} in your cart</span>
              <strong>{money(subtotal)}</strong>
            </p>
          )}

          {expiredEmail && (
            <p className="notice notice--warn signin-dialog__expired" role="status">
              Your session for <strong>{expiredEmail}</strong> has expired. Continue with Google to sign in again.
            </p>
          )}

          <div className="signin-dialog__actions">
            <GoogleSignInButton text="continue_with" returnTo={from} />
            <p className="signin-dialog__note">
              Google handles sign-in securely. Read our <Link to="/privacy-policy" onClick={onClose}>privacy policy</Link>.
            </p>
          </div>

          {!checkout && (
            <section className="signin-dialog__perks" aria-label="Account benefits">
              <h3 className="signin-dialog__perks-title">With an account you can</h3>
              <ul role="list">
                <li>
                  <span className="signin-dialog__perk-icon"><TruckIcon size={18} /></span>
                  <span><strong>Track your orders</strong><small>See every order and its delivery status.</small></span>
                </li>
                <li>
                  <span className="signin-dialog__perk-icon"><PinIcon size={18} /></span>
                  <span><strong>Save your addresses</strong><small>Check out faster next time.</small></span>
                </li>
                <li>
                  <span className="signin-dialog__perk-icon"><GiftIcon size={18} /></span>
                  <span><strong>Get member offers</strong><small>Hear first about new batches and deals.</small></span>
                </li>
              </ul>
            </section>
          )}
        </div>

        <footer className="signin-dialog__footer">
          {checkout ? (
            <Link to="/cart" className="signin-dialog__continue" onClick={onClose}>Back to cart</Link>
          ) : (
            <button type="button" className="signin-dialog__continue" onClick={onClose}>Continue shopping</button>
          )}
        </footer>
      </div>
    </dialog>
  )
}
