import { useEffect, useId, useRef, useState, type MouseEvent } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { getWelcomeCoupon, type WelcomeCoupon } from '../lib/api'
import { BRAND_LOGO, BRAND_LOGO_SIZE, BRAND_NAME } from '../lib/brand'
import { money } from '../lib/format'
import { useAuth } from '../state/auth'
import { CheckIcon, CloseIcon, GiftIcon, PasteIcon } from './Icons'
import { BrandButton } from './ui'

// The welcome popup: 5 seconds after a new visitor arrives, the newest first-order coupon and its code.
// It shows once per browser for each coupon: never again for that code once seen (closed or not),
// and again only when the store adds a newer first-order coupon. Never for a signed-in customer
// (a new one gets the coupon applied at checkout anyway), never when the store has no live
// first-order coupon (the backend answers null), and never on pages where it would get in the way.
const DELAY_MS = 5000
// While another popup (sign-in, offers) is open, try again a little later instead.
const RETRY_MS = 2000
// The codes this browser has already been shown.
const SHOWN = 'swahasree_welcome_offer_shown'
const QUIET_PATHS = ['/checkout', '/order-placed', '/login', '/unsubscribe']

function shownCodes(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(SHOWN) ?? '[]')
    return Array.isArray(saved) ? saved.filter((c): c is string => typeof c === 'string') : []
  } catch {
    return []
  }
}

function markShown(code: string) {
  try {
    // The last few are enough: older coupons are no longer live.
    localStorage.setItem(SHOWN, JSON.stringify([...shownCodes().filter((c) => c !== code), code].slice(-10)))
  } catch {
    // Storage blocked (private mode): it may show again next visit, nothing worse.
  }
}

function headline(c: WelcomeCoupon) {
  return c.discount_type === 'percentage' ? `${c.discount_value}% OFF` : `${money(c.discount_value)} OFF`
}

// "Up to ₹200 off · On orders above ₹499", leaving out what the coupon doesn't have.
function terms(c: WelcomeCoupon) {
  return [
    c.discount_type === 'percentage' && c.max_discount_amount ? `Up to ${money(c.max_discount_amount)} off` : null,
    c.min_subtotal ? `On orders above ${money(c.min_subtotal)}` : null,
  ].filter(Boolean).join(' · ')
}

export function WelcomeOffer() {
  const { session } = useAuth()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [coupon, setCoupon] = useState<WelcomeCoupon | null>(null)
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const textId = useId()
  const quiet = QUIET_PATHS.some((p) => pathname.startsWith(p)) || pathname.startsWith('/admin')
  const signedIn = !!session

  // Ask once the visitor has been here 5 seconds.
  useEffect(() => {
    if (quiet || signedIn) return
    const controller = new AbortController()
    let timer = window.setTimeout(function tryShow() {
      // Another popup is open: don't stack on top of it.
      if (document.querySelector('dialog[open]')) {
        timer = window.setTimeout(tryShow, RETRY_MS)
        return
      }
      getWelcomeCoupon(controller.signal)
        .then(({ coupon: offer }) => {
          if (!offer || shownCodes().includes(offer.code)) return
          // Remembered as soon as it opens, so leaving without closing it doesn't bring it back.
          markShown(offer.code)
          setCoupon(offer)
          setOpen(true)
        })
        .catch(() => {})
    }, DELAY_MS)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [quiet, signedIn])

  useEffect(() => {
    const el = dialog.current
    if (!el) return
    if (open && !el.open) el.showModal()
    else if (!open && el.open) el.close()
  }, [open, coupon])

  // Leaving for checkout or sign-in while it's open: close it quietly.
  useEffect(() => {
    if (quiet) setOpen(false)
  }, [quiet])

  const close = () => setOpen(false)

  const copy = async () => {
    if (!coupon) return
    try {
      await navigator.clipboard.writeText(coupon.code)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2500)
    } catch {
      // Clipboard refused: the code stays on screen to type in.
    }
  }

  const shop = () => {
    close()
    if (pathname !== '/shop') navigate('/shop')
  }

  // A click on the dimmed page around the card closes it.
  const onBackdrop = (event: MouseEvent<HTMLDialogElement>) => {
    if (event.target === event.currentTarget) close()
  }

  if (!coupon) return null
  const fine = terms(coupon)

  return (
    <dialog ref={dialog} className="welcome-offer" aria-labelledby={titleId} aria-describedby={textId}
      onClose={() => setOpen(false)} onCancel={close} onClick={onBackdrop}>
      <div className="welcome-offer__card">
        <button type="button" className="welcome-offer__close" aria-label="Close offer" onClick={close}>
          <CloseIcon size={20} />
        </button>

        <div className="welcome-offer__art">
          <img className="welcome-offer__logo" src={BRAND_LOGO} alt={BRAND_NAME} {...BRAND_LOGO_SIZE} />
          <span className="welcome-offer__big" aria-hidden>{headline(coupon)}</span>
          <span className="welcome-offer__on" aria-hidden>on your first order</span>
        </div>

        <div className="welcome-offer__body">
          <p className="welcome-offer__eyebrow"><GiftIcon size={16} /> Welcome to {BRAND_NAME}</p>
          <h2 id={titleId} className="welcome-offer__title">
            Get {coupon.discount_type === 'percentage' ? `${coupon.discount_value}%` : money(coupon.discount_value)} off your first order
          </h2>
          <p id={textId} className="welcome-offer__text">
            {coupon.description || 'Homemade Andhra pickles, podis and sweets, made the traditional way.'}
          </p>

          <div className="welcome-offer__code">
            <span className="welcome-offer__code-label">Use code</span>
            <span className="welcome-offer__code-value">{coupon.code}</span>
            <button type="button" className={`welcome-offer__copy${copied ? ' is-copied' : ''}`} onClick={copy}
              aria-label={copied ? `Copied ${coupon.code}` : `Copy code ${coupon.code}`}>
              {copied ? <><CheckIcon size={16} /> Copied</> : <><PasteIcon size={16} /> Copy</>}
            </button>
          </div>
          {fine && <p className="welcome-offer__terms">{fine}</p>}

          <BrandButton type="button" className="welcome-offer__cta" onClick={shop}>Shop now</BrandButton>
          <p className="welcome-offer__note">For new customers. Apply the code at checkout.</p>
        </div>
      </div>
    </dialog>
  )
}
