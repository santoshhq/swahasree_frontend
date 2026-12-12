import { BadgeCheck, ChevronDown, ChevronRight, CookingPot, CreditCard, Landmark, Leaf, MapPin, PackageCheck, ShieldCheck, ShoppingBasket, Smartphone, Sprout, Truck, Wallet } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { Link } from 'react-router'
import { CartIcon, ChevronIcon, LockIcon, TruckIcon } from '../Icons'

export function TrustStrip() {
  return (
    <div className="home-trust-strip">
      <ul className="container">
        <li><CartIcon size={20} /> Choose your pack size</li>
        <li><TruckIcon size={21} /> Delivery by PIN code</li>
        <li><LockIcon size={18} /> Secure checkout</li>
      </ul>
    </div>
  )
}

export function AboutSection() {
  return (
    <section className="home-section home-about" id="our-story" aria-labelledby="about-swahasree">
      <div className="container home-about__layout">
        <img src="/brand/andhra-kitchen.webp" alt="Hands spooning Andhra mango pickle into a glass jar" width="1100" height="733" loading="lazy" decoding="async" />
        <div className="home-about__copy">
          <p className="home-about__label">About Swahasree Foods</p>
          <h2 id="about-swahasree" className="section__title">Inspired by the Andhra family kitchen.</h2>
          <p>Some of the best meals start with a spoonful of pickle on hot rice, or a little podi and ghee alongside dosa.</p>
          <p>Swahasree Foods brings those familiar flavours to the everyday table, along with sweets to share and something crunchy for chai.</p>
          <details>
            <summary className="home-text-link">Know our story <ChevronIcon size={16} /></summary>
            <p>Our pantry takes its cues from the Andhra meals we grew up with. We bring pickles, podis, sweets and snacks together so that it’s easy to keep those traditions at your own table.</p>
          </details>
        </div>
      </div>
    </section>
  )
}

const licenseValue = (import.meta.env.VITE_FSSAI_LICENSE_NUMBER ?? '').trim()
const fssaiLicense = /^\d{14}$/.test(licenseValue) ? licenseValue : null
const customerCount = Number(import.meta.env.VITE_HOME_CUSTOMER_COUNT)
const numberFormat = new Intl.NumberFormat('en-IN')

const values = [
  { Icon: CookingPot, title: 'Authentic Andhra Recipes', copy: 'Traditional recipes passed down through generations, made the way home kitchens do.' },
  { Icon: PackageCheck, title: 'Small-Batch and Fresh', copy: 'Prepared in small batches and packed fresh, so you taste the difference.' },
  { Icon: Sprout, title: 'No Artificial Preservatives', copy: 'Pure ingredients, natural oils and spices. Nothing you can’t pronounce.' },
  { Icon: BadgeCheck, title: fssaiLicense ? 'Hygienic and FSSAI Licensed' : 'Hygienically Packed', copy: 'Made and packed in a clean kitchen.' },
]

function ReassuranceHeading({ id, title, subtitle }: { id: string; title: string; subtitle: string }) {
  return (
    <header className="home-reassurance__head">
      <h2 id={id}>{title}</h2>
      <span className="home-reassurance__divider" aria-hidden="true"><Leaf size={17} strokeWidth={2.25} /></span>
      <p>{subtitle}</p>
    </header>
  )
}

function ReassuranceIcon({ Icon }: { Icon: LucideIcon }) {
  return <span className="home-reassurance__icon" aria-hidden="true"><Icon size={28} strokeWidth={2.25} /></span>
}

export function WhyChooseUsSection() {
  return (
    <section className="home-section home-reassurance home-why" aria-labelledby="why-swahasree">
      <div className="container">
        <ReassuranceHeading id="why-swahasree" title="Why Swahasree Foods" subtitle="Andhra family recipes, made with care for your everyday table." />
        <ul className="home-values" role="list">
          {values.map(({ Icon, title, copy }) => (
            <li className="home-reassurance__card" key={title}>
              <ReassuranceIcon Icon={Icon} />
              <h3>{title}</h3>
              <p>{copy}</p>
              {Icon === BadgeCheck && fssaiLicense && <p className="home-values__license">FSSAI Lic. No. {fssaiLicense}</p>}
            </li>
          ))}
        </ul>
        {Number.isSafeInteger(customerCount) && customerCount > 0 && (
          <dl className="home-values__stats">
            <dt>customers served</dt>
            <dd>{numberFormat.format(customerCount)}</dd>
          </dl>
        )}
      </div>
    </section>
  )
}

// Razorpay checkout offers all of these, so every one is shown whenever online payment is on.
const paymentBadges: [key: string, label: string][] = [
  ['upi', 'UPI'],
  ['cards', 'Debit & credit cards'],
  ['netbanking', 'Net banking'],
  ['wallets', 'Wallets'],
]
const paymentIcons: Record<string, LucideIcon> = { upi: Smartphone, cards: CreditCard, netbanking: Landmark, wallets: Wallet }

// The route the parcel takes on the delivery map, from the kitchen pin to the door pin.
// Pins and labels sit well inside the edges, which are cropped on narrow phones.
const ROUTE = 'M150 172 C 200 172, 205 122, 255 118 S 330 72, 380 92 S 450 150, 494 74'

/**
 * A drawn street map for "Delivered to your door": blocks, a park, a river and streets, with a
 * dashed red route from "Our kitchen" to "Your door" and a truck on the way. The dashes drift
 * along the route (still when reduced motion is on). Decorative, so screen readers skip it.
 */
function DeliveryMap() {
  return (
    <div className="home-assurance__map" aria-hidden="true">
      <svg viewBox="0 0 640 240" preserveAspectRatio="xMidYMid slice" focusable="false">
        <rect width="640" height="240" fill="#fbeee0" />
        {/* River and park */}
        <path d="M-10 214 C 120 190, 210 238, 330 210 S 520 196, 650 222 L650 250 L-10 250 Z" fill="#d9e8ee" />
        <rect x="418" y="140" width="120" height="58" rx="14" fill="#e2ecd3" />
        <circle cx="448" cy="168" r="9" fill="#c9dcb3" /><circle cx="474" cy="160" r="12" fill="#c9dcb3" /><circle cx="505" cy="172" r="10" fill="#c9dcb3" />
        {/* City blocks */}
        <g fill="#f5e0ca">
          <rect x="20" y="24" width="96" height="56" rx="8" /><rect x="138" y="24" width="120" height="56" rx="8" />
          <rect x="282" y="18" width="84" height="44" rx="8" /><rect x="392" y="20" width="110" height="44" rx="8" />
          <rect x="530" y="96" width="92" height="60" rx="8" /><rect x="20" y="104" width="54" height="44" rx="8" />
          <rect x="250" y="138" width="130" height="46" rx="8" /><rect x="120" y="190" width="96" height="30" rx="8" />
          <rect x="584" y="20" width="44" height="52" rx="8" />
        </g>
        {/* Streets */}
        <g fill="none" stroke="#ffffff" strokeLinecap="round">
          <path d="M-10 92 H 650" strokeWidth="14" /><path d="M128 -10 V 250" strokeWidth="12" />
          <path d="M270 -10 C 270 80, 236 150, 236 250" strokeWidth="12" /><path d="M392 80 V 250" strokeWidth="10" />
          <path d="M520 -10 C 520 60, 560 90, 650 96" strokeWidth="10" /><path d="M-10 166 C 200 166, 300 128, 420 128" strokeWidth="10" />
        </g>
        {/* Route: a soft halo, then the moving red dashes */}
        <path d={ROUTE} fill="none" stroke="#da0203" strokeOpacity="0.16" strokeWidth="14" strokeLinecap="round" />
        <path className="home-assurance__route" d={ROUTE} fill="none" stroke="#da0203" strokeWidth="4" strokeLinecap="round" strokeDasharray="2 12" />
        {/* Truck on the way */}
        <g transform="translate(306 100)">
          <circle r="20" fill="#ffffff" stroke="#f0d2c4" strokeWidth="2" />
          <g transform="translate(-11 -11)" fill="none" stroke="#da0203" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M2 5h11v10H2z" /><path d="M13 9h4l3 3v3h-7" /><circle cx="6" cy="17" r="2" fill="#ffffff" /><circle cx="16" cy="17" r="2" fill="#ffffff" />
          </g>
        </g>
        {/* Kitchen pin */}
        <g transform="translate(150 172)">
          <ellipse cy="4" rx="10" ry="3" fill="#000" opacity="0.12" />
          <path d="M0 0 C -14 -16 -14 -36 0 -36 C 14 -36 14 -16 0 0 Z" fill="#da0203" />
          <circle cy="-24" r="5" fill="#ffffff" />
          <g transform="translate(-48 -66)">
            <rect width="96" height="24" rx="12" fill="#ffffff" stroke="#f0d2c4" />
            <text x="48" y="16" textAnchor="middle" fontSize="11" fontWeight="600" fill="#2b1810">Our kitchen</text>
          </g>
        </g>
        {/* Door pin */}
        <g transform="translate(494 74)">
          <ellipse cy="4" rx="10" ry="3" fill="#000" opacity="0.12" />
          <path d="M0 0 C -14 -16 -14 -36 0 -36 C 14 -36 14 -16 0 0 Z" fill="#2f6b3a" />
          <path d="M-5 -22 v-5 l5 -4 l5 4 v5 z" fill="#ffffff" />
          <g transform="translate(-44 6)">
            <rect width="88" height="24" rx="12" fill="#ffffff" stroke="#cfe0c4" />
            <text x="44" y="16" textAnchor="middle" fontSize="11" fontWeight="600" fill="#2b1810">Your door</text>
          </g>
        </g>
      </svg>
    </div>
  )
}

/**
 * Payment and delivery: how an order reaches the customer, in four numbered steps, then a panel on
 * paying online (Razorpay) and one on delivery (with a photo), and the shopping FAQ. Cash on
 * delivery isn't advertised here; checkout still shows whatever the store has switched on.
 */
export function PaymentAssurance() {
  const steps: { Icon: LucideIcon; title: string; copy: string }[] = [
    { Icon: ShoppingBasket, title: 'Pick your pack', copy: 'Choose a size and add it to your cart. Prices include all taxes.' },
    { Icon: ShieldCheck, title: 'Pay your way', copy: 'Pay securely by UPI, card, net banking or wallet.' },
    { Icon: PackageCheck, title: 'Packed with care', copy: 'Sealed and packed in our kitchen, then handed to the courier.' },
    { Icon: Truck, title: 'Track to your door', copy: 'Follow your parcel with your order ID or AWB number.' },
  ]

  return (
    <section className="home-section home-reassurance home-assurance" id="payment-delivery" aria-labelledby="assurance-heading">
      <div className="container">
        <ReassuranceHeading id="assurance-heading" title="Payment and delivery" subtitle="From our kitchen to your door, in four simple steps." />

        <ol className="home-steps">
          {steps.map(({ Icon, title, copy }, index) => (
            <li className="home-steps__item" key={title}>
              <span className="home-steps__badge" aria-hidden="true">
                <Icon size={24} strokeWidth={2} />
                <span className="home-steps__number">{index + 1}</span>
              </span>
              <h3>{title}</h3>
              <p>{copy}</p>
            </li>
          ))}
        </ol>

        <div className="home-assurance__grid">
          <article className="home-assurance__panel home-assurance__panel--pay">
            <div className="home-assurance__panel-head">
              <ReassuranceIcon Icon={ShieldCheck} />
              <div>
                <h3>Secure payments</h3>
                <p>Online payments go through Razorpay’s secure checkout. Visa, Mastercard and RuPay cards, all major UPI apps and banks.</p>
              </div>
            </div>
            <ul className="home-assurance__methods" aria-label="Ways to pay" role="list">
              {paymentBadges.map(([key, label]) => {
                const Icon = paymentIcons[key]
                return <li key={key}><Icon size={18} strokeWidth={2} aria-hidden="true" />{label}</li>
              })}
            </ul>
            <p className="home-assurance__note"><LockIcon size={15} />Your card and bank details go straight to Razorpay, never to us.</p>
          </article>

          <article className="home-assurance__panel home-assurance__panel--delivery">
            <DeliveryMap />
            <div className="home-assurance__panel-body">
              <div className="home-assurance__panel-head">
                <ReassuranceIcon Icon={MapPin} />
                <div>
                  <h3>Delivered to your door</h3>
                  <p>Enter your PIN code at checkout to see if we deliver there, the delivery charge and your estimated arrival.</p>
                </div>
              </div>
              <Link className="home-assurance__track" to="/track-order"><Truck size={18} aria-hidden="true" /> Track your order <ChevronRight size={17} aria-hidden="true" /></Link>
            </div>
          </article>
        </div>

        <details className="home-assurance__faq" id="shopping-faq">
          <summary>Shopping FAQ <ChevronDown size={20} aria-hidden="true" /></summary>
          <dl>
            <dt>How do I choose a pack size?</dt>
            <dd>Choose a size on the product card or product page to see its price before adding it to your cart.</dd>
            <dt>Where can I track my order?</dt>
            <dd>On Track Order, enter your order ID or the AWB number from your shipping update.</dd>
          </dl>
        </details>
      </div>
    </section>
  )
}
