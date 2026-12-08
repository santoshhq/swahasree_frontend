import { useEffect, useId, useRef, useState, type FormEvent, type MouseEvent } from 'react'
import { Link } from 'react-router'
import type { AvailableCoupon } from '../lib/api'
import { money } from '../lib/format'
import { CloseIcon, GiftIcon } from './Icons'

/** "10% off (up to ₹100)" or "₹100 off". */
function couponHeadline(c: Pick<AvailableCoupon, 'discount_type' | 'discount_value' | 'max_discount_amount'>) {
  return c.discount_type === 'percentage'
    ? `${c.discount_value}% off${c.max_discount_amount ? ` (up to ${money(c.max_discount_amount)})` : ''}`
    : `${money(c.discount_value)} off`
}

/** What a locked coupon still needs, in short: "Add ₹120 more" / "Add 2 more items". */
function unlockHint(c: AvailableCoupon) {
  if (c.amount_short > 0) return `Add ${money(c.amount_short)} more to unlock`
  if (c.quantity_short > 0) return `Add ${c.quantity_short} more item${c.quantity_short > 1 ? 's' : ''} to unlock`
  return c.message ?? 'Not available for this cart'
}

/**
 * The checkout's "See offers" button. It pulses while the cart has a coupon it could use but hasn't,
 * so the customer notices the saving.
 */
export function SeeOffersButton({ eligibleCount, attention, onClick }: { eligibleCount: number; attention: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      className={`see-offers${attention ? ' see-offers--pulse' : ''}`}
      onClick={onClick}
      aria-haspopup="dialog"
    >
      <GiftIcon size={16} />
      <span>See offers</span>
      {eligibleCount > 0 && <span className="see-offers__count" aria-label={`${eligibleCount} available`}>{eligibleCount}</span>}
    </button>
  )
}

/**
 * The coupon panel: a field to type a code at the top, then the coupons this cart can use (Apply),
 * then the ones it is close to, with what's missing and a way back to the shop.
 * onApply resolves to an error message, or null once the coupon is on the order.
 */
export function CouponOffersDialog({ open, onClose, coupons, loading, appliedCode, onApply }: {
  open: boolean
  onClose: () => void
  coupons: AvailableCoupon[]
  loading: boolean
  appliedCode: string | null
  onApply: (code: string) => Promise<string | null>
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const [input, setInput] = useState('')
  const [error, setError] = useState<string | null>(null)
  // The code being checked, so only that one button says "Applying…".
  const [busy, setBusy] = useState<string | null>(null)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) {
      setError(null)
      dialog.showModal()
    } else if (!open && dialog.open) dialog.close()
  }, [open])

  useEffect(() => {
    const dialog = ref.current
    const viewport = window.visualViewport
    if (!open || !dialog || !viewport) return

    // On mobile, the keyboard can shrink the visual viewport without changing CSS viewport units.
    const updateViewport = () => {
      dialog.style.setProperty('--coupon-viewport-height', `${viewport.height}px`)
      const inset = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop)
      dialog.style.setProperty('--coupon-viewport-bottom', `${inset}px`)
    }
    updateViewport()
    viewport.addEventListener('resize', updateViewport)
    viewport.addEventListener('scroll', updateViewport)
    return () => {
      viewport.removeEventListener('resize', updateViewport)
      viewport.removeEventListener('scroll', updateViewport)
    }
  }, [open])

  const apply = async (code: string) => {
    const clean = code.trim().toUpperCase()
    if (!clean || busy) return
    setBusy(clean)
    setError(null)
    const problem = await onApply(clean)
    setBusy(null)
    if (problem) setError(problem)
    else {
      setInput('')
      onClose()
    }
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    apply(input)
  }

  // A click on the dimmed area around the panel closes it.
  const onClick = (e: MouseEvent<HTMLDialogElement>) => {
    if (e.target === e.currentTarget) onClose()
  }

  const eligible = coupons.filter((c) => c.eligible)
  const locked = coupons.filter((c) => !c.eligible)

  return (
    <dialog ref={ref} className="coupon-dialog" aria-labelledby={titleId} onClose={onClose} onClick={onClick}>
      <header className="coupon-dialog__header">
        <h2 id={titleId}>Offers &amp; coupons</h2>
        <button type="button" className="coupon-dialog__close" aria-label="Close offers" onClick={onClose}>
          <CloseIcon size={20} />
        </button>
      </header>

      <div className="coupon-dialog__body">
        <form className="coupon-dialog__form" onSubmit={submit}>
          <label htmlFor={`${titleId}-code`} className="visually-hidden">Coupon code</label>
          <input
            id={`${titleId}-code`}
            placeholder="Enter coupon code"
            value={input}
            onChange={(e) => { setInput(e.target.value.toUpperCase()); setError(null) }}
            autoCapitalize="characters"
            autoComplete="off"
          />
          <button type="submit" className="coupon-dialog__apply" disabled={!input.trim() || !!busy}>
            {busy && busy === input.trim().toUpperCase() ? 'Applying…' : 'Apply'}
          </button>
        </form>
        {error && <p className="field__error" role="alert">{error}</p>}

        {loading && !coupons.length ? (
          <p className="coupon-dialog__empty">Looking for offers…</p>
        ) : !coupons.length ? (
          <p className="coupon-dialog__empty">No offers right now. Have a code? Enter it above.</p>
        ) : (
          <>
            {eligible.length > 0 && (
              <section className="coupon-dialog__group" aria-label="Coupons you can use">
                <h3>Available for you</h3>
                <ul>
                  {eligible.map((c) => (
                    <li key={c.code} className="coupon-card coupon-card--ready">
                      <div className="coupon-card__info">
                        <span className="coupon-card__head">
                          <span className="coupon-card__code">{c.code}</span>
                          {c.first_order && <span className="coupon-card__tag">New users only</span>}
                        </span>
                        <strong>{couponHeadline(c)}</strong>
                        {c.description && <small>{c.description}</small>}
                        {c.discount > 0 && <span className="coupon-card__save">You save {money(c.discount)}</span>}
                      </div>
                      {appliedCode === c.code ? (
                        <span className="coupon-card__applied">Applied</span>
                      ) : (
                        <button type="button" className="coupon-dialog__apply" onClick={() => apply(c.code)} disabled={!!busy}>
                          {busy === c.code ? 'Applying…' : 'Apply'}
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {locked.length > 0 && (
              <section className="coupon-dialog__group" aria-label="Coupons you can unlock">
                <h3>Unlock more savings</h3>
                <ul>
                  {locked.map((c) => (
                    <li key={c.code} className="coupon-card coupon-card--locked">
                      <div className="coupon-card__info">
                        <span className="coupon-card__head">
                          <span className="coupon-card__code">{c.code}</span>
                          {c.first_order && <span className="coupon-card__tag">New users only</span>}
                        </span>
                        <strong>{couponHeadline(c)}</strong>
                        {c.description && <small>{c.description}</small>}
                        <span className="coupon-card__hint">{unlockHint(c)}</span>
                      </div>
                      <Link to="/shop" className="coupon-card__shop" onClick={onClose}>Continue shopping</Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </div>
    </dialog>
  )
}
