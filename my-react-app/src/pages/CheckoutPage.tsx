import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router'
import { ActionBar } from '../components/ActionBar'
import { AddressForm } from '../components/AddressForm'
import { CheckoutSteps } from '../components/CheckoutSteps'
import { useConfetti } from '../components/Confetti'
import { CouponOffersDialog, SeeOffersButton } from '../components/CouponOffers'
import { OfferNudges } from '../components/Offers'
import { CartIcon, CardIcon, CashIcon, EditIcon, GiftIcon, InfoIcon, LockIcon, PinIcon, PlusIcon, TruckIcon, UserIcon } from '../components/Icons'
import { BrandButton, ProductImage } from '../components/ui'
import { ApiError, getAvailableCoupons, getMyAddresses, getPaymentOptions, getShippingQuote, placeOrder, validateCoupon, verifyPayment } from '../lib/api'
import { ADDRESS_TYPES } from '../lib/addresses'
import { CustomizedControls, FlavorEditor } from '../components/FlavorOptions'
import { editorId, lineKey } from '../lib/flavor'
import { useOfferPreview } from '../lib/offers'
import { money, plural, taxIncluded } from '../lib/format'
import { payWithRazorpay } from '../lib/razorpay'
import type { Customer, CouponQuote, OrderItem, PaymentMethod, SavedAddress } from '../lib/types'
import { useFetch } from '../lib/useFetch'
import { useAuth } from '../state/auth'
import { normalizeFlavors, orderLine, useCart, type CartItem } from '../state/cart'
import { useSignIn } from '../state/signIn'
import { usePageMeta } from '../lib/seo'

// Fields that bring up the phone keyboard (not the payment radio buttons).
function isTextField(target: EventTarget): boolean {
  return target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement
    || (target instanceof HTMLInputElement && !['radio', 'checkbox', 'button', 'submit'].includes(target.type))
}

function newKey(): string {
  return crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`
}

function isExpired(err: Error | null): boolean {
  return err instanceof ApiError && (err.status === 401 || err.status === 403)
}

// Ordering needs a signed-in customer:
//   not signed in          -> the sign-in panel (SignInDialog), over the order summary
//   signed in, no address  -> add the first delivery address
//   signed in with address -> the default address is preselected; change, edit or add one
export function CheckoutPage() {
  usePageMeta({ title: 'Checkout', noindex: true })
  const { session } = useAuth()
  const { items } = useCart()
  const lines = items.filter((i) => !i.unavailable)
  if (!lines.length) return <Navigate to="/cart" replace />
  if (!session) return <CheckoutSignIn />
  return <CheckoutForm key={session.token} token={session.token} customer={session.customer} />
}

// Title, what's in the cart and its price, and the way back to the cart.
function CheckoutHead({ itemCount, subtotal, cartLinkDesktopOnly = false }: {
  itemCount: number
  subtotal: number
  cartLinkDesktopOnly?: boolean
}) {
  return (
    <header className="checkout__head">
      <div>
        <h1>Checkout</h1>
        <p className="checkout__meta">
          <span className="checkout__chip">{plural(itemCount, 'item')}</span>
          <span className="checkout__chip checkout__chip--price">Subtotal <strong>{money(subtotal)}</strong></span>
          <span className="checkout__meta-note">Delivery calculated by PIN code</span>
        </p>
      </div>
      <Link to="/cart" className={cartLinkDesktopOnly ? 'checkout__back checkout__back--desktop' : 'checkout__back'}>
        <EditIcon size={14} /> Edit cart
      </Link>
    </header>
  )
}

// The cart's lines in the summary: a quantity badge on the photo, then the size, count and unit price.
// A customized item shows a tag; "Edit" opens its levels just below it.
function SummaryItems({ items, freeItems }: { items: CartItem[]; freeItems: OrderItem[] }) {
  const { setFlavor, clearFlavor } = useCart()
  const [editing, setEditing] = useState<string | null>(null)
  return (
    <ul className="summary__items">
      {items.map((i) => (
        <li key={lineKey(i)}>
          <span className="summary__thumb-wrap">
            <ProductImage src={i.image} alt="" className="summary__thumb" />
            <span className="summary__qty" aria-hidden>{i.quantity}</span>
          </span>
          <span className="summary__item-name">
            {i.product_name}
            <small>{i.variant_name} · Qty {i.quantity}{i.quantity > 1 && <> × {money(i.price)}</>}</small>
            {i.customization && (
              <CustomizedControls selection={i.customization} open={editing === lineKey(i)} editorId={editorId(i)}
                onToggle={() => setEditing(editing === lineKey(i) ? null : lineKey(i))} />
            )}
          </span>
          <span className="summary__item-price">{money(i.price * i.quantity)}</span>
          {editing === lineKey(i) && i.customization && (
            <FlavorEditor id={editorId(i)} settings={i.customization_settings} selection={i.customization}
              onChange={(field, level) => setFlavor(i.product_id, field, level)}
              onClear={() => { clearFlavor(i.product_id); setEditing(null) }} />
          )}
        </li>
      ))}
      {freeItems.map((i) => (
        <li key={`free|${i.offer_id}|${i.product_id}|${i.variant_name}`} className="summary__free">
          <span className="summary__thumb-wrap">
            <ProductImage src={i.image} alt="" className="summary__thumb" />
            <span className="summary__qty" aria-hidden>{i.quantity}</span>
          </span>
          <span className="summary__item-name">{i.product_name}<small>{i.variant_name} · Qty {i.quantity} · {i.offer_title}</small></span>
          <span className="free-price">FREE</span>
        </li>
      ))}
    </ul>
  )
}

function CheckoutSignIn() {
  const { expiredEmail } = useAuth()
  const { openSignIn } = useSignIn()
  const { items, subtotal } = useCart()
  const available = normalizeFlavors(items).filter((i) => !i.unavailable)
  const itemCount = available.reduce((n, l) => n + l.quantity, 0)
  const offerPreview = useOfferPreview(available.map(({ product_id, variant_name, quantity }) => ({ product_id, variant_name, quantity })))

  // The same sign-in panel as everywhere else, opened straight away. Signing in swaps this page for
  // the checkout form, so nothing else is needed afterwards.
  useEffect(() => {
    openSignIn({ purpose: 'checkout' })
    // Once, when checkout opens signed out.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="container page checkout">
      <CheckoutHead itemCount={itemCount} subtotal={subtotal} />

      <div className="checkout-layout">
        <div className="checkout-form">
        {/* Signed out: the cart is done, signing in is the start of the address step. */}
        <CheckoutSteps current={2} />
        <section className="checkout-signin" aria-labelledby="checkout-signin-title">
          <span className="checkout-signin__icon" aria-hidden><UserIcon size={24} /></span>
          <h2 id="checkout-signin-title">Sign in to continue</h2>
          {expiredEmail ? (
            <p className="notice notice--warn" role="status">Your sign-in has ended. Please sign in again. Your cart is saved.</p>
          ) : (
            <p className="checkout-signin__lead">Use your mobile number or email to place your order.</p>
          )}
          {/* In case the popup was closed: open it again. */}
          <BrandButton type="button" aria-haspopup="dialog" onClick={() => openSignIn({ purpose: 'checkout' })}>Sign in to continue</BrandButton>
          <p className="checkout-signin__note"><LockIcon size={14} /> Your cart is saved while you sign in.</p>
        </section>
        </div>

        <aside className="summary" aria-label="Order summary">
          <h2><CartIcon size={20} /> Your order <span className="summary__count">{plural(itemCount, 'item')}</span></h2>
          <SummaryItems items={available} freeItems={offerPreview?.free_items ?? []} />
          <dl className="summary__rows">
            <div><dt>Subtotal</dt><dd>{money(subtotal)}</dd></div>
            <div><dt>Delivery</dt><dd className="summary__pending">After you add an address</dd></div>
            <div className="summary__total">
              <dt>Total so far<small> plus delivery</small></dt>
              <dd>{money(subtotal)}</dd>
            </div>
          </dl>
        </aside>
      </div>
    </div>
  )
}

function CheckoutForm({ token, customer }: { token: string; customer: Customer }) {
  const navigate = useNavigate()
  const { signOut } = useAuth()
  const { items, subtotal } = useCart()
  const available = normalizeFlavors(items).filter((i) => !i.unavailable)
  const [notes, setNotes] = useState('')
  // Every order needs an email for its confirmation. Email sign-ins have one; an account
  // opened with a mobile number types it here.
  const [orderEmail, setOrderEmail] = useState(customer.email ?? '')
  const [orderEmailError, setOrderEmailError] = useState<string | null>(null)
  const orderEmailInput = useRef<HTMLInputElement>(null)
  const [placing, setPlacing] = useState(false)
  // What the button is waiting on, so the customer knows the payment window is coming.
  const [stage, setStage] = useState<'placing' | 'paying' | 'confirming'>('placing')
  const [orderError, setOrderError] = useState<string | null>(null)
  const [chosenMethod, setChosenMethod] = useState<PaymentMethod | null>(null)
  // True while a text field has focus: the phone keyboard is up, so the pinned total bar steps aside.
  const [typing, setTyping] = useState(false)
  const payButton = useRef<HTMLButtonElement>(null)

  const [couponInput, setCouponInput] = useState('')
  const [coupon, setCoupon] = useState<CouponQuote | null>(null)
  const [couponError, setCouponError] = useState<string | null>(null)
  const [checkingCoupon, setCheckingCoupon] = useState(false)
  // A coupon that works gets a little celebration: confetti from the coupon box.
  const couponBox = useRef<HTMLDivElement>(null)
  const { fire: celebrate, confetti } = useConfetti()

  // One key per checkout: if the connection drops after the order was saved, pressing the
  // button again returns that same order instead of creating a second one.
  const idempotencyKey = useRef(newKey())

  // ---- Delivery address: one of the saved ones, or the form to add / edit one ----
  const addresses = useFetch((signal) => getMyAddresses(token, signal), `addresses|${token}`)
  const saved = addresses.data?.addresses ?? []
  const [chosenAddressId, setChosenAddressId] = useState<string | null>(null)
  // Preselected: the one picked on this page, else the default, else the first.
  const selected: SavedAddress | null =
    saved.find((a) => a.address_id === chosenAddressId) ?? saved.find((a) => a.is_default) ?? saved[0] ?? null
  const [editor, setEditor] = useState<{ address: SavedAddress | null } | null>(null)
  // A new customer (or one who deleted every address) goes straight to the form.
  const noAddresses = addresses.data !== null && saved.length === 0
  const showingForm = editor !== null || noAddresses

  // The sign-in lasts a day; after that, back to the sign-in panel (the cart is kept).
  const addressesExpired = isExpired(addresses.error)
  useEffect(() => {
    if (addressesExpired) signOut('expired')
  }, [addressesExpired, signOut])

  const lines = available.map(({ product_id, variant_name, quantity }) => ({ product_id, variant_name, quantity }))
  // Free items from offers: shown in the summary, and added to the order by the backend.
  const offerPreview = useOfferPreview(lines)
  const freeItems = offerPreview?.free_items ?? []
  // The store decides which payment methods it takes; any product in the cart identifies the store.
  const firstProduct = lines[0]?.product_id ?? ''
  // An empty cart redirects below, so there is nothing to ask the server about.
  const paymentOptions = useFetch(
    (signal) => (firstProduct ? getPaymentOptions(firstProduct, signal) : Promise.resolve(null)),
    `payment-options|${firstProduct}`,
  )
  const methods = paymentOptions.data?.methods ?? []
  const method: PaymentMethod | null = chosenMethod && methods.includes(chosenMethod) ? chosenMethod : paymentOptions.data?.default ?? null

  // Delivery charge from Shiprocket to the chosen address's PIN code; asked again when the address,
  // the payment method (cash on delivery costs more to ship), the coupon (delivery is free above the
  // store's order value, counted after the discount) or the cart changes.
  const pincode = !showingForm && selected ? selected.PIN_code : ''
  const pinReady = /^[1-9]\d{5}$/.test(pincode)
  const cartKey = lines.map((l) => `${l.product_id}:${l.variant_name}:${l.quantity}`).join(',')
  const couponCode = coupon?.code ?? null
  const shippingKey = pinReady && method ? `${pincode}|${method}|${couponCode ?? ''}|${cartKey}` : ''
  const shipping = useFetch(async (signal) => {
    if (!shippingKey || !method) return null
    return { key: shippingKey, quote: await getShippingQuote(pincode, lines, method, couponCode, signal, token) }
  }, `shipping|${shippingKey}`)
  const shippingQuote = !shipping.loading && shipping.data?.key === shippingKey ? shipping.data.quote : null
  const shippingFee = shippingQuote?.shipping_fee ?? null
  const split = shippingQuote?.partial_prepaid_quote
  const prepaid = method === 'PREPAID'
  const partial = method === 'PARTIAL_PREPAID'
  const online = prepaid || partial
  const waitingForDelivery = shippingFee === null || (partial && !split)

  const discount = coupon?.pricing.discount ?? 0
  const codFee = method && !prepaid ? paymentOptions.data?.cod_fee ?? 0 : 0
  const total = split ? (split.amount_paise + split.balance_paise) / 100 : Math.max(0, subtotal - discount) + codFee + (shippingFee ?? 0)
  const payNow = partial ? split && split.amount_paise / 100 : total
  const payOnDelivery = split && split.balance_paise / 100
  const maxCod = paymentOptions.data?.max_cod_order_value ?? null
  const codTooLarge = method === 'COD' && maxCod !== null && total > maxCod

  // A different method or coupon is a different order, so it gets a new key. The key is kept
  // only for retrying the same order: pressing Pay again after closing Razorpay reopens it.
  const startNewOrder = () => { idempotencyKey.current = newKey() }

  const chooseMethod = (next: PaymentMethod) => {
    if (next === method) return
    setChosenMethod(next)
    setOrderError(null)
    startNewOrder()
  }

  const chooseAddress = (id: string) => {
    if (id === selected?.address_id) return
    setChosenAddressId(id)
    setOrderError(null)
    startNewOrder()
  }

  // A saved address becomes the chosen one; the list is read again for the new default flags.
  const addressSaved = (address: SavedAddress) => {
    setChosenAddressId(address.address_id)
    setEditor(null)
    setOrderError(null)
    startNewOrder()
    addresses.reload()
  }

  // The coupons this customer can use, checked against this cart, for "See offers" (with the
  // first-order coupon while they have no orders). Asked again when the cart changes.
  const [offersOpen, setOffersOpen] = useState(false)
  const availableCoupons = useFetch(
    (signal) => (lines.length ? getAvailableCoupons(lines, signal, token) : Promise.resolve(null)),
    `available-coupons|${cartKey}`,
  )
  const offerCoupons = availableCoupons.data?.coupons ?? []
  const eligibleCount = offerCoupons.filter((c) => c.eligible).length

  // A new customer's first-order coupon goes on by itself: the one saving the most on this cart.
  // Only while no coupon is applied, and not again once they've removed it on this page.
  const [autoApplied, setAutoApplied] = useState(false)
  const autoDeclined = useRef(false)
  const autoTried = useRef<string | null>(null)
  useEffect(() => {
    if (coupon || autoDeclined.current || !availableCoupons.data) return
    const best = availableCoupons.data.coupons
      .filter((c) => c.first_order && c.eligible)
      .sort((a, b) => b.discount - a.discount)[0]
    // Once per cart: a cart that changes gets one more try.
    if (!best || autoTried.current === `${best.code}|${cartKey}`) return
    autoTried.current = `${best.code}|${cartKey}`
    let cancelled = false
    validateCoupon(best.code, lines, token)
      .then((quote) => {
        if (cancelled) return
        setCoupon((current) => current ?? quote)
        setAutoApplied(true)
        startNewOrder()
        requestAnimationFrame(() => celebrate(couponBox.current))
      })
      // Not usable after all (e.g. used up a moment ago): checkout simply goes on without it.
      .catch(() => {})
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [availableCoupons.data, coupon])

  // Apply from the offers panel; returns the reason it didn't work, for the panel to show.
  const applyFromOffers = async (code: string): Promise<string | null> => {
    try {
      setCoupon(await validateCoupon(code, lines, token))
      setCouponInput('')
      setCouponError(null)
      startNewOrder()
      // After the panel closes, so the confetti bursts from the coupon box on the page.
      requestAnimationFrame(() => celebrate(couponBox.current))
      return null
    } catch (err) {
      return (err as Error).message
    }
  }

  const applyCoupon = async (event: FormEvent) => {
    event.preventDefault()
    const code = couponInput.trim()
    if (!code) return
    setCheckingCoupon(true)
    setCouponError(null)
    try {
      setCoupon(await validateCoupon(code, lines, token))
      startNewOrder()
      celebrate(couponBox.current)
    } catch (err) {
      setCoupon(null)
      setCouponError((err as Error).message)
    } finally {
      setCheckingCoupon(false)
    }
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (showingForm || !selected) {
      setOrderError('Save your delivery address first.')
      return
    }
    if (!method || waitingForDelivery) return
    const email = orderEmail.trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setOrderEmailError('Enter the email for your order confirmation.')
      orderEmailInput.current?.focus()
      return
    }
    setPlacing(true)
    setStage('placing')
    setOrderError(null)
    const a = selected
    try {
      const { order, payment } = await placeOrder(
        token,
        {
          // The email is the signed-in account's (or the one typed above); name and phone are the delivery address's.
          customer: { full_name: a.full_name, email_id: email, mobile_number: a.mobile_number },
          shipping_address: {
            line1: a.House_number_building_street,
            line2: a.Area_or_locality || null,
            landmark: a.Landmark || null,
            city: a.City_or_town,
            country: a.Country ?? 'India',
            state: a.State,
            pincode: a.PIN_code,
          },
          items: available.map(orderLine),
          coupon_code: coupon?.code,
          payment_method: method,
          partial_prepaid_quote: split ?? undefined,
          notes: notes.trim() || undefined,
        },
        idempotencyKey.current,
      )

      let placed = order
      if (payment && split && (payment.amount !== split.amount_paise || order.payment.balance_paise !== split.balance_paise)) {
        navigate(`/account/orders/${order.order_id}`, { replace: true })
        return
      }
      if (payment) {
        setStage('paying')
        const result = await payWithRazorpay(payment, 'SWAHASREE FOODS')
        setStage('confirming')
        placed = (await verifyPayment(order.order_id, result)).order
      } else if (order.status === 'cancelled') {
        // Retrying an online payment after it timed out: that order is gone, the next press makes a new one.
        startNewOrder()
        throw new Error('That payment attempt expired. Press Pay again to start a new one.')
      }
      // The confirmation page empties the cart. Emptying it here would re-render this page with
      // no items before the navigation lands, and its "empty cart" redirect to /cart would win.
      navigate('/order-placed', { replace: true, state: { order: placed } })
    } catch (err) {
      if (isExpired(err as Error)) {
        signOut('expired')
        return
      }
      // A coupon that stopped working is dropped so the next try goes through at full price, visibly.
      if (err instanceof ApiError && /coupon/i.test(err.message)) {
        setCoupon(null)
        startNewOrder()
      }
      if (partial && err instanceof ApiError && /Partial COD (amounts changed|is not available)/i.test(err.message)) {
        paymentOptions.reload()
        shipping.reload()
      }
      setOrderError((err as Error).message)
      setPlacing(false)
    }
  }

  const busyLabel = stage === 'paying' ? 'Waiting for payment…' : stage === 'confirming' ? 'Confirming payment…' : 'Placing order…'
  const buttonLabel = placing ? busyLabel
    : partial ? (payNow == null ? 'Pay advance now' : `Pay ${money(payNow)} Now`)
    : prepaid ? (payNow == null ? 'Pay securely' : `Pay ${money(payNow)} Securely`)
    : 'Place order'
  const itemCount = lines.reduce((n, l) => n + l.quantity, 0)
  const cannotPay = placing || !method || codTooLarge || waitingForDelivery || showingForm
  const firstName = customer.name?.split(' ')[0]

  // The address step is done once a saved address is chosen (not while adding or editing one).
  const addressChosen = !showingForm && selected !== null

  return (
    <div className="container page checkout">
      <CheckoutHead itemCount={itemCount} subtotal={subtotal} cartLinkDesktopOnly />

      <form
        className="checkout-layout"
        onSubmit={submit}
        noValidate
        onFocus={(e) => setTyping(isTextField(e.target))}
        onBlur={() => setTyping(false)}
      >
        <div className="checkout-form">
          {/* In the left column, so it's as wide as the boxes under it and the summary sits beside it. */}
          <CheckoutSteps current={addressChosen ? 3 : 2} />

          <div className="checkout__account">
            {customer.picture
              ? <img src={customer.picture} alt="" className="checkout__avatar" referrerPolicy="no-referrer" />
              : <span className="checkout__avatar checkout__avatar--initials" aria-hidden>{initials(customer.name || customer.email || '#')}</span>}
            <span className="checkout__account-text">
              Ordering as <strong>{customer.name || customer.email || customer.phone_number}</strong>
              {customer.email
                ? <small>{customer.email}: your order confirmation goes here</small>
                : <small>Signed in with {customer.phone_number}</small>}
            </span>
            <button type="button" className="text-button" onClick={() => signOut()}>Sign out</button>
          </div>

          {!customer.email && (
            <div className={`field checkout__order-email${orderEmailError ? ' field--error' : ''}`}>
              <label htmlFor="checkout-order-email">Email for your order confirmation</label>
              <input
                ref={orderEmailInput}
                id="checkout-order-email"
                type="email"
                autoComplete="email"
                inputMode="email"
                value={orderEmail}
                onChange={(e) => { setOrderEmail(e.target.value); setOrderEmailError(null) }}
                aria-invalid={orderEmailError ? true : undefined}
                aria-describedby={orderEmailError ? 'checkout-order-email-error' : undefined}
                maxLength={254}
                required
              />
              {orderEmailError && <p id="checkout-order-email-error" className="field__error" role="alert">{orderEmailError}</p>}
            </div>
          )}

          <fieldset className="form-section">
            <legend><span className="checkout__section-icon" aria-hidden><PinIcon size={18} /></span>Delivery address</legend>
            {addresses.error && !addressesExpired ? (
              <div className="notice notice--warn" role="alert">
                Couldn't load your addresses. <button type="button" className="text-button" onClick={addresses.reload}>Try again</button>
              </div>
            ) : !addresses.data ? (
              <p className="form-section__hint">Loading your addresses…</p>
            ) : showingForm ? (
              <>
                <p className="form-section__hint">
                  {noAddresses
                    ? `Welcome${firstName ? `, ${firstName}` : ''}! Where should we deliver? We'll save this address to your account, so next time it's ready.`
                    : editor?.address ? 'Update this address. Changes are saved to your account.' : 'Add another address to your account.'}
                </p>
                <AddressForm
                  key={editor?.address?.address_id ?? 'new'}
                  token={token}
                  address={editor?.address ?? null}
                  defaultName={customer.name ?? ''}
                  isFirst={noAddresses}
                  onSaved={addressSaved}
                  onCancel={noAddresses ? undefined : () => setEditor(null)}
                />
              </>
            ) : (
              <>
                <div className="address-list" role="radiogroup" aria-label="Deliver to">
                  {saved.map((a) => (
                    <AddressCard
                      key={a.address_id}
                      address={a}
                      checked={a.address_id === selected?.address_id}
                      onChoose={() => chooseAddress(a.address_id)}
                      onEdit={() => setEditor({ address: a })}
                    />
                  ))}
                </div>
                <button type="button" className="address-add" onClick={() => setEditor({ address: null })}>
                  <PlusIcon size={18} /> Add a new address
                </button>
              </>
            )}
            {pinReady && (
              <div className={`delivery-check${shipping.error ? ' delivery-check--error' : ''}`} role="status">
                <TruckIcon size={18} />
                {shipping.error ? (
                  <span>
                    {shipping.error.message}{' '}
                    <button type="button" className="text-button" onClick={shipping.reload}>Try again</button>
                  </span>
                ) : shippingQuote ? (
                  <span>
                    Delivery to <strong>{shippingQuote.pincode}</strong>: <strong>{shippingQuote.shipping_fee ? money(shippingQuote.shipping_fee) : 'Free'}</strong>
                    {shippingQuote.free_shipping_reason === 'zone' && ' (free delivery to your area)'}
                    {shippingQuote.free_shipping_reason === 'min_order' && shippingQuote.free_shipping_threshold !== null
                      && ` (free delivery on orders of ${money(shippingQuote.free_shipping_threshold)} or more)`}
                    {shippingQuote.delivery_date
                      ? <>, arrives by <strong>{arrivalDay(shippingQuote.delivery_date)}</strong></>
                      : shippingQuote.estimated_delivery_days ? `, arrives in about ${plural(shippingQuote.estimated_delivery_days, 'day')}` : ''}
                  </span>
                ) : (
                  <span>Checking delivery to {pincode}…</span>
                )}
              </div>
            )}
            <div className="field">
              <label htmlFor="field-notes">Delivery instructions (optional)</label>
              <textarea id="field-notes" rows={2} maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Call before delivery" />
            </div>
          </fieldset>
        </div>

        <aside className="summary" aria-label="Order summary">
          <div className="summary__head">
            <h2><CartIcon size={20} /> Your order <span className="summary__count">{plural(itemCount, 'item')}</span></h2>
            <Link to="/cart" className="checkout__back summary__edit-cart"><EditIcon size={14} /> Edit cart</Link>
          </div>
          <SummaryItems items={available} freeItems={freeItems} />
          <OfferNudges nudges={offerPreview?.nudges ?? []} />

          <div className="coupon" ref={couponBox}>
            {coupon ? (
              <div className="coupon__applied coupon__applied--win" role="status">
                <span className="coupon__badge" aria-hidden><GiftIcon size={20} /></span>
                <span className="coupon__win">
                  <strong>{coupon.code} applied!</strong>
                  <span>{discount > 0 ? <>You save <b>{money(discount)}</b> on this order</> : coupon.description ?? 'Coupon added to your order'}</span>
                  {autoApplied && coupon.first_order_only && <small className="coupon__auto">First order offer, applied for you</small>}
                </span>
                <button type="button" className="text-button" onClick={() => {
                  if (autoApplied) autoDeclined.current = true
                  setAutoApplied(false); setCoupon(null); setCouponInput(''); startNewOrder()
                }}>Remove</button>
              </div>
            ) : (
              <div className="coupon__form">
                <label htmlFor="coupon-code" className="visually-hidden">Coupon code</label>
                <input
                  id="coupon-code"
                  placeholder="Coupon code"
                  value={couponInput}
                  onChange={(e) => { setCouponInput(e.target.value.toUpperCase()); setCouponError(null) }}
                  onKeyDown={(e) => { if (e.key === 'Enter') applyCoupon(e) }}
                  autoCapitalize="characters"
                />
                <button type="button" className="text-button" onClick={applyCoupon} disabled={checkingCoupon || !couponInput.trim()}>
                  {checkingCoupon ? 'Checking…' : 'Apply'}
                </button>
              </div>
            )}
            {couponError && <p className="field__error" role="alert">{couponError}</p>}
            <SeeOffersButton eligibleCount={coupon ? 0 : eligibleCount} attention={!coupon && eligibleCount > 0} onClick={() => setOffersOpen(true)} />
          </div>
          <dl className="summary__rows">
            <div><dt>Subtotal</dt><dd>{money(subtotal)}</dd></div>
            {discount > 0 && <div className="summary__discount"><dt>Coupon discount</dt><dd>−{money(discount)}</dd></div>}
            <div>
              <dt>Delivery</dt>
              <dd className={shippingFee === null ? 'summary__pending' : undefined}>
                {shippingFee !== null ? (shippingFee ? money(shippingFee) : 'Free')
                  : !pinReady ? 'Choose an address'
                  : shipping.error ? 'Not available' : 'Calculating…'}
              </dd>
            </div>
            {codFee > 0 && <div><dt>Cash on delivery fee</dt><dd>{money(codFee)}</dd></div>}
            <div className="summary__total">
              <dt>{partial ? 'Order total' : prepaid ? 'Total payable' : 'To pay on delivery'}{shippingFee === null && <small> plus delivery</small>}</dt>
              <dd>{money(total)}</dd>
            </div>
          </dl>
          <p className="summary__tax">Including {money(taxIncluded(Math.max(0, subtotal - discount)))} in taxes</p>
          {!!shippingQuote?.amount_left_for_free_shipping && (
            <p className="free-delivery-nudge" role="status">
              <TruckIcon size={16} />
              <span className="free-delivery-nudge__text">
                Add <strong>{money(shippingQuote.amount_left_for_free_shipping)}</strong> more for FREE delivery
              </span>
              <Link to="/shop" className="text-button free-delivery-nudge__shop">Continue shopping</Link>
            </p>
          )}
          {/* Free delivery reached (0 left; null means the store has no threshold): same spot, a nudge to add more. */}
          {shippingQuote?.amount_left_for_free_shipping === 0 && (
            <p className="free-delivery-nudge free-delivery-nudge--done" role="status">
              <TruckIcon size={16} />
              <span className="free-delivery-nudge__text">
                <strong>FREE delivery</strong> unlocked! Missed something?
              </span>
              <Link to="/shop" className="text-button free-delivery-nudge__shop">Continue shopping</Link>
            </p>
          )}

          <fieldset className="summary__payment">
            <legend><CardIcon size={18} /> Payment method</legend>
            {paymentOptions.error ? (
              <div className="notice notice--warn" role="alert">
                Couldn't load the payment options. <button type="button" className="text-button" onClick={paymentOptions.reload}>Try again</button>
              </div>
            ) : !paymentOptions.data ? (
              <p className="form-section__hint">Loading payment options…</p>
            ) : methods.length === 0 ? (
              <p className="field__error" role="alert">No payment methods are available right now.</p>
            ) : (
              <div className="payment-options" role="radiogroup" aria-label="Payment method">
                {methods.includes('PREPAID') && (
                  <label className={`payment-option${prepaid ? ' is-on' : ''}`}>
                    <input type="radio" name="payment" checked={prepaid} onChange={() => chooseMethod('PREPAID')} />
                    <CardIcon />
                    <div>
                      <strong>Pay Online</strong>
                      <p>UPI, Cards, Net Banking &amp; Wallets via Razorpay</p>
                    </div>
                  </label>
                )}
                {methods.includes('COD') && (
                  <label className={`payment-option${method === 'COD' ? ' is-on' : ''}`}>
                    <input type="radio" name="payment" checked={method === 'COD'} onChange={() => chooseMethod('COD')} />
                    <CashIcon />
                    <div>
                      <strong>Cash on delivery</strong>
                      <p>Pay in cash when your order arrives.</p>
                    </div>
                  </label>
                )}
                {methods.includes('PARTIAL_PREPAID') && (
                  <label className={`payment-option${partial ? ' is-on' : ''}`}>
                    <input type="radio" name="payment" checked={partial} onChange={() => chooseMethod('PARTIAL_PREPAID')} />
                    <CardIcon />
                    <div>
                      <strong>Partial COD</strong>
                      <p>Pay {split?.percent ?? paymentOptions.data.partial_prepaid_percent}% online and the remaining amount on delivery</p>
                    </div>
                  </label>
                )}
                {partial && split && (
                  <dl className="payment-split" aria-label="Partial COD breakdown">
                    <div><dt>Total order value</dt><dd>{money(total)}</dd></div>
                    <div className="payment-split__now"><dt>Advance payment ({split.percent}%)</dt><dd>{money(payNow)}</dd></div>
                    <div><dt>Remaining on delivery</dt><dd>{money(payOnDelivery)}</dd></div>
                  </dl>
                )}
                {partial && split && (
                  // The advance covers the delivery charge: it is spent either way once the parcel is shipped.
                  <p className="payment-split__policy" role="note">
                    <InfoIcon size={16} />
                    <span>If the order is cancelled or not accepted at delivery, the delivery charges are kept from your advance and the remaining amount is refunded.</span>
                  </p>
                )}
                {codTooLarge && (
                  <p className="field__error">
                    Cash on delivery is available for orders up to {money(maxCod)}.
                    {methods.includes('PREPAID') ? ' Please pay online instead.' : ''}
                  </p>
                )}
              </div>
            )}
          </fieldset>
          {confetti}
          {orderError && <p className="notice notice--warn" role="alert">{orderError}</p>}
          <BrandButton ref={payButton} type="submit" aria-busy={placing || undefined} disabled={cannotPay} className="summary__cta">
            {buttonLabel}
          </BrandButton>
          <p className="summary__note">
            {partial
              ? split && <>Pay {money(payNow)} through Razorpay now and {money(payOnDelivery)} in cash on delivery. </>
              : prepaid
                ? <>You'll pay {money(total)} in Razorpay's secure window. Your order is confirmed once the payment goes through. </>
                : <>By placing the order you agree to pay {money(total)} in cash on delivery. </>}
            <Link to="/cart" className="summary__note-edit">Edit cart</Link>
          </p>
          {online && <p className="checkout__secure"><LockIcon size={14} /> Payments are processed securely by Razorpay</p>}
        </aside>

        <ActionBar target={payButton} paused={typing}>
          <div className="action-bar__total">
            <span>{online ? 'To pay now' : 'To pay on delivery'} · {shippingFee === null ? 'plus delivery' : plural(itemCount, 'item')}</span>
            <strong className="price">{payNow == null ? '—' : money(payNow)}</strong>
          </div>
          <BrandButton type="submit" aria-busy={placing || undefined} disabled={cannotPay}>
            {placing ? busyLabel : online ? 'Pay now' : 'Place order'}
          </BrandButton>
        </ActionBar>
      </form>
      <CouponOffersDialog
        open={offersOpen}
        onClose={() => setOffersOpen(false)}
        coupons={offerCoupons}
        loading={availableCoupons.loading}
        appliedCode={coupon?.code ?? null}
        onApply={applyFromOffers}
      />
    </div>
  )
}

// "Santosh Kumar" → "SK"; an email → its first letter.
function initials(name: string): string {
  const words = name.split('@')[0].trim().split(/\s+/).filter(Boolean)
  return ((words[0]?.[0] ?? '') + (words.length > 1 ? words[words.length - 1][0] : '')).toUpperCase() || '?'
}

function AddressCard({ address: a, checked, onChoose, onEdit }: {
  address: SavedAddress
  checked: boolean
  onChoose: () => void
  onEdit: () => void
}) {
  const type = ADDRESS_TYPES.find((t) => t.id === a.address_type) ?? ADDRESS_TYPES[2]
  const Icon = type.icon
  return (
    <div className={`address-card${checked ? ' is-on' : ''}`}>
      <label className="address-card__choose">
        <input type="radio" name="delivery-address" checked={checked} onChange={onChoose} />
        <span className="address-card__body">
          <span className="address-card__head">
            <Icon size={16} />
            <strong>{type.label}</strong>
            {a.is_default && <span className="address-card__badge">Default</span>}
          </span>
          <span className="address-card__name">{a.full_name} · {a.mobile_number}</span>
          <span className="address-card__lines">
            {[a.House_number_building_street, a.Area_or_locality, a.Landmark && `Near ${a.Landmark}`, a.City_or_town, `${a.State} ${a.PIN_code}`, a.Country ?? 'India']
              .filter(Boolean)
              .join(', ')}
          </span>
        </span>
      </label>
      <button type="button" className="text-button address-card__edit" onClick={onEdit} aria-label={`Edit ${type.label} address`}>
        <EditIcon /> Edit
      </button>
    </div>
  )
}

// "Sat, 18 Oct" from a YYYY-MM-DD day (read as a local day, not UTC midnight).
function arrivalDay(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })
}
