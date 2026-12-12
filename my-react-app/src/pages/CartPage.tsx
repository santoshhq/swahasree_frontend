import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { Link } from 'react-router'
import { ActionBar } from '../components/ActionBar'
import { CustomizedControls, FlavorEditor } from '../components/FlavorOptions'
import { editorId, lineKey } from '../lib/flavor'
import { BackIcon, GiftIcon, TrashIcon, TruckIcon } from '../components/Icons'
import { FreeCartLines, OfferNudges } from '../components/Offers'
import { ProductSection } from '../components/ProductSection'
import { QuantityStepper } from '../components/QuantityStepper'
import { BrandLink, EmptyState, ProductImage } from '../components/ui'
import { ApiError, getCartPerks, getProduct, getProducts, isShownInStore, type CartPerks } from '../lib/api'
import { money, plural } from '../lib/format'
import { useOfferPreview } from '../lib/offers'
import type { Product } from '../lib/types'
import { useAuth } from '../state/auth'
import { normalizeFlavors, useCart, type CartItem } from '../state/cart'
import { useSignIn } from '../state/signIn'
import { usePageMeta } from '../lib/seo'
import { useFetch } from '../lib/useFetch'

export function CartPage() {
  usePageMeta({ title: 'Your cart', noindex: true })
  const { items, count, subtotal, setQuantity, setFlavor, clearFlavor, remove, replace } = useCart()
  const [checking, setChecking] = useState(false)
  // The line whose customization is open for editing, if any.
  const [editing, setEditing] = useState<string | null>(null)
  const checkoutButton = useRef<HTMLAnchorElement>(null)
  const { session } = useAuth()
  const { openSignIn } = useSignIn()
  // Signed out, "Checkout" opens the sign-in panel first; once signed in it carries on to checkout.
  const toCheckout = (event: MouseEvent<HTMLAnchorElement>) => {
    if (session) return
    event.preventDefault()
    openSignIn({ from: '/checkout', purpose: 'checkout' })
  }
  const productIds = [...new Set(items.map((i) => i.product_id))].sort().join(',')
  // Free items from offers, shown under the paid ones; the order works them out again when placed.
  const offers = useOfferPreview(items.filter((i) => !i.unavailable).map(({ product_id, variant_name, quantity }) => ({ product_id, variant_name, quantity })))
  const freeItems = offers?.free_items ?? []
  // Free delivery threshold and first-order discount, as the admin has them set right now.
  const perkLines = items.filter((i) => !i.unavailable).map(({ product_id, variant_name, quantity }) => ({ product_id, variant_name, quantity }))
  const perkKey = perkLines.map((l) => `${l.product_id}:${l.variant_name}:${l.quantity}`).join(',')
  const perks = useFetch(
    (signal) => (perkLines.length ? getCartPerks(perkLines, signal, session?.token) : Promise.resolve(null)),
    `cart-perks|${perkKey}|${session?.token ?? ''}`,
  ).data

  // Prices or stock may have changed since things were added: refresh them from the store.
  useEffect(() => {
    if (!productIds) return
    const controller = new AbortController()
    setChecking(true)
    Promise.all(
      productIds.split(',').map((id) =>
        getProduct(id, controller.signal)
          .then((p): [string, Product | null] => [id, p])
          // 404: the product was removed or hidden. Other errors: keep the line as it is.
          .catch((err): [string, Product | null | undefined] => [id, err instanceof ApiError && err.status === 404 ? null : undefined]),
      ),
    )
      .then((results) => {
        const fresh = new Map(results)
        // Updater form: quantity changes made while this was loading are kept.
        replace((current) =>
          current.map((item): CartItem => {
            const product = fresh.get(item.product_id)
            if (product === undefined) return item
            const variant = product?.variants.find((v) => v.variant_name === item.variant_name)
            if (!product || !isShownInStore(product) || !variant || !variant.in_stock) return { ...item, unavailable: true }
            return {
              ...item, unavailable: false, price: variant.price, product_name: product.product_name,
              image: product.product_imgs?.[0] ?? item.image, net_weight_grams: variant.net_weight_grams,
              customization_settings: product.customization,
            }
          }),
        )
      })
      .catch(() => {})
      .finally(() => setChecking(false))
    return () => controller.abort()
    // Only re-check when the set of products changes, not on every quantity change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productIds])

  if (!items.length) {
    return (
      <div className="container page">
        <EmptyState title="Your cart is empty">
          <p>Explore pickles and pantry favourites whenever you’re ready.</p>
          {/* A cart saved on another device (or from a reminder email) shows once signed in. */}
          {!session && (
            <p>
              Added items on another device?{' '}
              <button type="button" className="text-button" onClick={() => openSignIn({ from: '/cart' })}>Sign in</button>{' '}
              to see your saved cart.
            </p>
          )}
          <BrandLink to="/shop">Start shopping</BrandLink>
        </EmptyState>
        <CartBestSellers inCart={[]} placement="empty" />
      </div>
    )
  }

  const unavailable = items.filter((i) => i.unavailable)
  // Levels only count once the product's minimum weight is in the cart, as at checkout.
  const customized = new Map(normalizeFlavors(items).map((i) => [i.product_id, i.customization]))

  return (
    <div className="container page">
      <header className="page-head page-head--split cart-head">
        <h1>Your cart</h1>
        <Link to="/shop" className="cart-head__shop">
          <BackIcon size={16} /> Continue shopping
        </Link>
      </header>

      <div className="checkout-layout">
        <section aria-label="Items in your cart">
          {unavailable.length > 0 && (
            <p className="notice notice--warn" role="alert">
              {unavailable.length === 1 ? 'One item is' : `${unavailable.length} items are`} no longer available.
              Remove {unavailable.length === 1 ? 'it' : 'them'} to check out.
            </p>
          )}
          <ul className="cart-list">
            {items.map((item) => (
              <li key={`${item.product_id}|${item.variant_name}`} className={`cart-line${item.unavailable ? ' cart-line--out' : ''}`}>
                <Link to={`/product/${item.product_id}`} className="cart-line__image" tabIndex={-1} aria-hidden>
                  <ProductImage src={item.image} alt="" />
                </Link>
                <div className="cart-line__info">
                  <Link to={`/product/${item.product_id}`} className="cart-line__name">{item.product_name}</Link>
                  <span className="cart-line__variant">{item.variant_name}</span>
                  {item.unavailable ? (
                    <span className="tag tag--muted">Not available</span>
                  ) : (
                    <span className="cart-line__unit">{money(item.price)} each</span>
                  )}
                  {/* Only a tag; "Edit" opens the levels under this item. */}
                  {!item.unavailable && customized.get(item.product_id) && (
                    <CustomizedControls selection={customized.get(item.product_id)} open={editing === lineKey(item)}
                      editorId={editorId(item)} onToggle={() => setEditing(editing === lineKey(item) ? null : lineKey(item))} />
                  )}
                </div>
                <div className="cart-line__actions">
                  {!item.unavailable && (
                    <QuantityStepper value={item.quantity} onChange={(n) => setQuantity(item.product_id, item.variant_name, n)} label={item.product_name} />
                  )}
                  <button className="icon-button" onClick={() => remove(item.product_id, item.variant_name)} aria-label={`Remove ${item.product_name} ${item.variant_name}`}>
                    <TrashIcon />
                  </button>
                </div>
                <p className="cart-line__total price">{item.unavailable ? '' : money(item.price * item.quantity)}</p>
                {editing === lineKey(item) && !item.unavailable && customized.get(item.product_id) && (
                  <FlavorEditor id={editorId(item)} settings={item.customization_settings} selection={customized.get(item.product_id)}
                    onChange={(field, level) => setFlavor(item.product_id, field, level)}
                    onClear={() => { clearFlavor(item.product_id); setEditing(null) }} />
                )}
              </li>
            ))}
            <FreeCartLines items={freeItems} />
          </ul>
          <OfferNudges nudges={offers?.nudges ?? []} />
          {/* Phones and tablets: right under the items, before the summary. */}
          <CartBestSellers inCart={items.map((i) => i.product_id)} placement="inline" />
        </section>

        <aside className="summary" aria-label="Order summary">
          <h2>Summary</h2>
          <dl className="summary__rows">
            {freeItems.length > 0 && <div><dt>Free items</dt><dd>{plural(freeItems.reduce((n, i) => n + i.quantity, 0), 'item')}</dd></div>}
            <div><dt>Delivery</dt><dd>At checkout, by PIN code</dd></div>
            <div className="summary__total"><dt>Subtotal</dt><dd>{money(subtotal)}</dd></div>
          </dl>
          <CartPerkLines perks={perks} />
          <p className="summary__note">Have a coupon? Add it at checkout, where you also choose how to pay.</p>
          {unavailable.length || checking ? (
            <button className="brand-button" disabled>
              <span>{checking ? 'Checking prices…' : 'Remove unavailable items'}</span>
              <span className="brand-button__dot" />
            </button>
          ) : (
            <BrandLink ref={checkoutButton} to="/checkout" className="summary__cta" onClick={toCheckout} hasPopup={!session}>Checkout</BrandLink>
          )}
        </aside>

        {/* Only while checkout is possible: the bar's target only exists then. */}
        {!unavailable.length && !checking && (
          <ActionBar target={checkoutButton}>
            <div className="action-bar__total">
              <span>Total · {plural(count, 'item')}</span>
              <strong className="price">{money(subtotal)}</strong>
            </div>
            <BrandLink to="/checkout" onClick={toCheckout} hasPopup={!session}>Checkout</BrandLink>
          </ActionBar>
        )}
      </div>

      {/* Desktop: below the whole cart, items and summary, at full width. */}
      <CartBestSellers inCart={items.map((i) => i.product_id)} placement="below" />
    </div>
  )
}

// "Best Sellers" under the cart items: the products the admin marked as best sellers, leaving out the
// ones already in the cart. Nothing shows while it loads, on an error, or when none are left to suggest.
// placement: "inline" under the items (phones and tablets only), "below" the whole cart (desktop only),
// "empty" under the empty-cart message (every size). CSS shows one of inline / below per screen.
function CartBestSellers({ inCart, placement }: { inCart: string[]; placement: 'inline' | 'below' | 'empty' }) {
  const list = useFetch((signal) => getProducts({ best_seller: true, sort: 'newest', limit: 12 }, signal), 'cart-best-sellers')
  const taken = new Set(inCart)
  const products = (list.data?.products ?? [])
    .filter((p) => isShownInStore(p) && p.best_seller !== false && !taken.has(p.product_id))
    .slice(0, 8)
  if (!products.length) return null
  return (
    <div className={`cart-suggestions cart-suggestions--${placement}`}>
      <ProductSection id={`cart-best-sellers-${placement}`} eyebrow="Add to your order" title="Best Sellers"
        more={{ to: '/shop', label: 'View all' }} products={products} contained={false} rail />
    </div>
  )
}

// "10% off (up to ₹100)" or "₹100 off", plus "on orders above ₹500" when there's a minimum.
function firstOrderText(offer: NonNullable<CartPerks['first_order']>) {
  const off = offer.discount_type === 'percentage'
    ? `${offer.discount_value}% off${offer.max_discount_amount ? ` (up to ${money(offer.max_discount_amount)})` : ''}`
    : `${money(offer.discount_value)} off`
  return `${off}${offer.min_subtotal ? ` on orders above ${money(offer.min_subtotal)}` : ''}`
}

/** Above the checkout button: how far the cart is from free delivery, and the first-order discount. */
function CartPerkLines({ perks }: { perks: CartPerks | null }) {
  if (!perks) return null
  const threshold = perks.free_shipping_threshold
  const left = perks.amount_left_for_free_shipping
  const offer = perks.first_order
  if (threshold === null && !offer) return null
  const progress = threshold ? Math.min(100, (perks.subtotal / threshold) * 100) : 0
  return (
    <div className="cart-perks" role="status">
      {threshold !== null && left !== null && (
        <div className={`cart-perk cart-perk--shipping${left === 0 ? ' cart-perk--done' : ''}`}>
          <TruckIcon size={18} />
          <div className="cart-perk__body">
            {left > 0 ? (
              <p>
                Add <strong>{money(left)}</strong> more for <strong>FREE delivery</strong>{' '}
                <Link to="/shop" className="text-button cart-perk__more">Continue shopping</Link>
              </p>
            ) : (
              <p>You’ve unlocked <strong>FREE delivery</strong></p>
            )}
            <span className="cart-perk__bar" aria-hidden><span style={{ width: `${progress}%` }} /></span>
            {left > 0 && <small>Free delivery on orders above {money(threshold)}</small>}
          </div>
        </div>
      )}
      {offer && (
        <div className="cart-perk cart-perk--first">
          <GiftIcon size={18} />
          <div className="cart-perk__body">
            <p>New User? Get <strong>{firstOrderText(offer)}</strong></p>
            {offer.description && <small>{offer.description}</small>}
          </div>
        </div>
      )}
    </div>
  )
}
