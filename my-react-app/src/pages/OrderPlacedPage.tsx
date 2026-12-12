import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { ArrowRight, Check, ClipboardCheck, Copy, House, Mail, MapPin, PackageCheck, SlidersHorizontal, Truck, type LucideIcon } from 'lucide-react'
import { useCart } from '../state/cart'
import { ProductImage } from '../components/ui'
import { FLAVOR_FIELDS, FLAVOR_LABELS } from '../lib/flavor'
import { money, partialPayment } from '../lib/format'
import type { Order, OrderStatus } from '../lib/types'
import { usePageMeta } from '../lib/seo'

/**
 * After checkout: the order the checkout just placed arrives in the navigation state (CheckoutPage),
 * so a refresh shows it again without placing or paying anything twice, and nothing is fetched.
 * Opened without that state (a bookmark, another tab), it shows a short generic thank-you instead.
 */
export function OrderPlacedPage() {
  usePageMeta({ title: 'Order confirmed', noindex: true })
  const order = (useLocation().state as { order?: Order } | null)?.order
  const { clear } = useCart()

  // The order is saved, so the cart it came from is done with.
  useEffect(() => {
    if (order) clear()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order?.order_id])

  return (
    <div className="placed">
      <div className="container placed__inner">
        <section className="placed-hero" aria-labelledby="placed-title">
          <SuccessMark />
          <p className="placed-hero__eyebrow">Order confirmed</p>
          <h1 id="placed-title" className="placed-hero__title">Thank you for your order!</h1>
          <p className="placed-hero__lead">You've made a delicious choice. Thank you for shopping with Swahasree Foods.</p>
          {order && <OrderReference reference={order.order_number} />}
          {order && <OrderProgress status={order.status} />}
          <div className="placed-actions">
            <Link to="/track-order" state={{ orderId: order?.order_id }} className="placed-btn placed-btn--primary">
              <Truck size={18} aria-hidden /> Track my order <ArrowRight size={18} aria-hidden className="placed-btn__arrow" />
            </Link>
            <Link to="/shop" className="placed-btn placed-btn--secondary">Continue shopping</Link>
          </div>
        </section>

        {order ? <OrderDetails order={order} /> : (
          <p className="placed-card placed-fallback">
            <Mail size={20} aria-hidden /> We've emailed you the order details. You can also find this order under My orders.
          </p>
        )}

        <footer className="placed-brand">
          <span className="placed-brand__rule" aria-hidden />
          <p>A Taste of Home in Every Bite.</p>
          <span className="placed-brand__rule" aria-hidden />
        </footer>
      </div>
    </div>
  )
}

/** A circle and a tick that draw themselves once (about half a second); still with reduced motion. */
function SuccessMark() {
  return (
    <div className="placed-mark" aria-hidden>
      <span className="placed-mark__spark placed-mark__spark--1" />
      <span className="placed-mark__spark placed-mark__spark--2" />
      <span className="placed-mark__spark placed-mark__spark--3" />
      <svg viewBox="0 0 80 80" className="placed-mark__svg">
        <circle cx="40" cy="40" r="38" className="placed-mark__ring" />
        <circle cx="40" cy="40" r="30" className="placed-mark__disc" />
        <path d="M27 41l9 9 17-19" className="placed-mark__tick" />
      </svg>
    </div>
  )
}

function OrderReference({ reference }: { reference: string }) {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(false), 2000)
    return () => window.clearTimeout(timer)
  }, [copied])
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(reference)
      setCopied(true)
    } catch { /* Clipboard blocked: the ID is still there to select. */ }
  }
  return (
    <div className="placed-ref">
      <span className="placed-ref__label">Order ID</span>
      <strong className="placed-ref__value">#{reference}</strong>
      <button type="button" className="placed-ref__copy" onClick={() => void copy()} aria-label={copied ? 'Order ID copied' : 'Copy order ID'}>
        {copied ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}
      </button>
      <span className="visually-hidden" role="status">{copied ? 'Order ID copied' : ''}</span>
    </div>
  )
}

// How far along each status is. Only what the backend says has happened is lit.
const STAGES: { label: string; Icon: LucideIcon; reachedAt: OrderStatus[] }[] = [
  { label: 'Confirmed', Icon: ClipboardCheck, reachedAt: ['placed', 'confirmed', 'packed', 'shipped', 'out_for_delivery', 'delivered'] },
  { label: 'Processing', Icon: PackageCheck, reachedAt: ['confirmed', 'packed', 'shipped', 'out_for_delivery', 'delivered'] },
  { label: 'Shipped', Icon: Truck, reachedAt: ['shipped', 'out_for_delivery', 'delivered'] },
  { label: 'Delivered', Icon: House, reachedAt: ['delivered'] },
]

function OrderProgress({ status }: { status: OrderStatus }) {
  // An unpaid, cancelled or returned order doesn't fit these steps: no tracker rather than a wrong one.
  if (!STAGES[0].reachedAt.includes(status)) return null
  const reached = STAGES.filter((stage) => stage.reachedAt.includes(status)).length
  return (
    <ol className="placed-steps" aria-label="Order progress">
      {STAGES.map(({ label, Icon }, i) => (
        <li key={label} className={`placed-steps__step${i < reached ? ' is-done' : ''}`} aria-current={i === reached - 1 ? 'step' : undefined}>
          <span className="placed-steps__icon"><Icon size={18} aria-hidden /></span>
          <span className="placed-steps__label">{label}</span>
          <span className="visually-hidden">{i < reached ? ' (done)' : ' (to come)'}</span>
        </li>
      ))}
    </ol>
  )
}

function OrderDetails({ order }: { order: Order }) {
  const customized = order.items.filter((item) => FLAVOR_FIELDS.some((field) => item.customization?.[field]))
  const address = order.shipping_address
  return (
    <div className="placed-grid">
      <div className="placed-col">
        <PaymentSummary order={order} />
        <section className="placed-card" aria-labelledby="placed-items">
          <h2 id="placed-items" className="placed-card__title">Your items</h2>
          <ul className="placed-items">
            {order.items.map((item) => (
              <li key={`${item.product_id}|${item.variant_name}|${item.is_free ? 'free' : ''}`} className="placed-item">
                <span className="placed-item__image"><ProductImage src={item.image} alt="" /></span>
                <span className="placed-item__info">
                  <strong>{item.product_name}</strong>
                  <span>{item.variant_name} · Qty {item.quantity}</span>
                </span>
                <span className="placed-item__price">{item.is_free ? <em>Free</em> : money(item.line_total)}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="placed-col">
        <section className="placed-card" aria-labelledby="placed-address">
          <h2 id="placed-address" className="placed-card__title placed-card__title--icon"><MapPin size={18} aria-hidden /> Delivering to</h2>
          <address className="placed-address">
            <strong>{order.customer.full_name}</strong>
            <span>{address.line1}</span>
            {address.line2 && <span>{address.line2}</span>}
            {address.landmark && <span>Near {address.landmark}</span>}
            <span>{address.city}, {address.state} {address.pincode}</span>
            {order.customer.mobile_number && <span className="placed-address__phone">Phone: {order.customer.mobile_number}</span>}
          </address>
        </section>

        {customized.length > 0 && (
          <section className="placed-card" aria-labelledby="placed-custom">
            <h2 id="placed-custom" className="placed-card__title placed-card__title--icon"><SlidersHorizontal size={18} aria-hidden /> Prepared your way</h2>
            <p className="placed-card__sub">Your selected product customizations.</p>
            <ul className="placed-custom">
              {customized.map((item) => (
                <li key={`${item.product_id}|${item.variant_name}`}>
                  <strong>{item.product_name} · {item.variant_name}</strong>
                  <span className="placed-custom__chips">
                    {FLAVOR_FIELDS.filter((field) => item.customization?.[field]).map((field) => (
                      <span key={field} className="placed-chip">{FLAVOR_LABELS[field]} level: <b>{item.customization?.[field]}</b></span>
                    ))}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {order.customer.email_id && (
          <section className="placed-card placed-mail" aria-label="Order confirmation email">
            <span className="placed-mail__icon"><Mail size={20} aria-hidden /></span>
            <span>
              <strong>Order confirmation email</strong>
              Your order details are on their way to <b className="placed-mail__email">{order.customer.email_id}</b>.
            </span>
          </section>
        )}
      </div>
    </div>
  )
}

/** Amounts come from the order as saved; "paid" only shows once the backend has recorded the payment. */
function PaymentSummary({ order }: { order: Order }) {
  const { pricing, payment } = order
  const split = partialPayment(order)
  const paidOnline = payment.status === 'paid'
  const advancePaid = payment.status === 'partially_paid'
  return (
    <section className="placed-card" aria-labelledby="placed-payment">
      <h2 id="placed-payment" className="placed-card__title">Payment summary</h2>
      <dl className="placed-rows">
        <div><dt>Items</dt><dd>{money(pricing.subtotal)}</dd></div>
        {pricing.discount > 0 && (
          <div className="placed-rows__save"><dt>Discount{order.coupon ? ` (${order.coupon.code})` : ''}</dt><dd>−{money(pricing.discount)}</dd></div>
        )}
        <div><dt>Delivery</dt><dd>{pricing.shipping_fee > 0 ? money(pricing.shipping_fee) : 'Free'}</dd></div>
        {pricing.cod_fee > 0 && <div><dt>Cash on delivery fee</dt><dd>{money(pricing.cod_fee)}</dd></div>}
        <div className="placed-rows__total"><dt>Total order amount</dt><dd>{money(pricing.total)}</dd></div>
        {split && (
          <div className="placed-rows__paid">
            <dt>{advancePaid ? <><Check size={15} aria-hidden /> Paid online</> : 'Online advance (pending)'}</dt>
            <dd>{money(split.online)}</dd>
          </div>
        )}
      </dl>

      {split ? (
        <div className="placed-due">
          <span>Pay on delivery</span>
          <strong>{money(split.balance)}</strong>
        </div>
      ) : payment.method === 'PREPAID' ? (
        paidOnline ? (
          <div className="placed-due placed-due--paid">
            <span><Check size={16} aria-hidden /> Paid online</span>
            <strong>{money(pricing.total)}</strong>
          </div>
        ) : (
          <div className="placed-due">
            <span>Payment pending</span>
            <strong>{money(pricing.total)}</strong>
          </div>
        )
      ) : (
        <div className="placed-due">
          <span>Pay in cash on delivery</span>
          <strong>{money(pricing.total)}</strong>
        </div>
      )}
    </section>
  )
}
