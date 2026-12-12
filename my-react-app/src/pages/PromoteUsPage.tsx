import { useEffect, useRef, useState, type ComponentPropsWithoutRef, type FormEvent } from 'react'
import { Link } from 'react-router'
import {
  ArrowIcon, CheckIcon, FacebookIcon, GiftIcon, InstagramIcon, LockIcon, MailIcon, MinusIcon,
  PlusIcon, YouTubeIcon,
} from '../components/Icons'
import { ApiError, submitPromotion, type PromotionPlatform } from '../lib/api'
import { SUPPORT_EMAIL } from '../lib/format'
import { usePageMeta } from '../lib/seo'
import { useAuth } from '../state/auth'
import './promoteUs.css'

const PLATFORMS = [
  {
    id: 'instagram', label: 'Instagram', Icon: InstagramIcon, hosts: ['instagram.com', 'instagr.am'],
    field: 'Instagram Post / Reel URL', placeholder: 'https://www.instagram.com/p/…',
    example: 'Share an original product photo or Reel. A Story works when its link stays accessible for verification.',
  },
  {
    id: 'youtube', label: 'YouTube', Icon: YouTubeIcon, hosts: ['youtube.com', 'youtu.be'],
    field: 'YouTube Video / Short URL', placeholder: 'https://youtu.be/…',
    example: 'Post an original video or Short showing an unboxing, pickle tasting, or review of your order.',
  },
  {
    id: 'facebook', label: 'Facebook', Icon: FacebookIcon, hosts: ['facebook.com', 'fb.com', 'fb.watch'],
    field: 'Facebook Post / Video URL', placeholder: 'https://www.facebook.com/…',
    example: 'Share an original post or video about your experience, such as a meal featuring a product you ordered.',
  },
] as const

type Details = { name: string; mobile: string; email: string; orderId: string }
type DetailField = keyof Details
type Errors = Partial<Record<DetailField | 'platforms' | PromotionPlatform, string>>

const STEPS = [
  { title: 'Enjoy Your Order', text: 'Enjoy your Swahasree Foods products and capture your genuine experience.' },
  { title: 'Share Your Experience', text: 'Publish your original photo, video, Reel, or review on Instagram, YouTube, or Facebook.' },
  { title: 'Submit Your Post', text: 'Enter your order details and paste your social media post link into the form above.' },
  { title: 'Receive Your Reward', text: 'Our team reviews your submission and emails approved customers a coupon for their next eligible order.' },
]

const GUIDELINES = [
  'Share an original post about a genuine Swahasree Foods purchase.',
  'Use an Order ID that matches an eligible order.',
  'Keep your post accessible until we’ve reviewed it.',
  'Make sure your Swahasree Foods products are easy to identify.',
  'Paste a valid link to each post you submit.',
  'Check your email address and use the email or mobile number from your order.',
  'Send one reward submission per eligible order, unless the campaign terms say otherwise.',
  'Rewards depend on verification and promotional eligibility.',
  'Your coupon terms will list any restrictions before you redeem it.',
]

const FAQS = [
  { question: 'How long does verification take?', answer: 'Our team reviews the order details and checks that each post is accessible and eligible. Review time can vary by submission.' },
  { question: 'Do I need a large following?', answer: 'No. Genuine experiences matter more than follower counts.' },
  { question: 'Does my review have to be positive?', answer: 'No. Honest feedback is welcome. Share what you genuinely thought of your order.' },
  { question: 'Where can I find my Order ID?', answer: <>Look in your order confirmation email or under <Link to="/account">My Orders</Link> in your account.</> },
  { question: 'Can I submit multiple platforms?', answer: 'Yes. Select each platform you posted on and add one link per platform in the same submission.' },
  { question: 'When will I receive my coupon?', answer: 'Once your submission is verified and approved, the team sends your coupon to the email address you provided.' },
  { question: 'Can I use my coupon immediately?', answer: 'You can apply the coupon after you receive it, on an eligible order and according to the terms sent with it.' },
]

const EMAIL_PATTERN = /^[^\s@."]+(?:\.[^\s@."]+)*@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+$/u
const ORDER_NUMBER = /^[A-Z]{3}\d{7}$/i
const LEGACY_ORDER_ID = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i

function linkError(platform: (typeof PLATFORMS)[number], value: string) {
  const link = value.trim()
  if (!link) return `Paste the link to your ${platform.label} post.`
  if (link.length > 2083 || /\s/.test(link)) return 'Copy the post link again and paste it as one complete URL.'

  let url: URL
  try {
    url = new URL(link)
  } catch {
    return 'Enter the full link, starting with https://.'
  }

  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || !/^https?:\/\//i.test(link)) {
    return 'Enter the full link, starting with https://.'
  }
  if (!platform.hosts.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`))) {
    return `Enter a link from ${platform.label}.`
  }

  const path = url.pathname
  const isPost = {
    instagram: () => /^\/(?:[^/]+\/)?(?:p|reel|reels|tv|share)\/[^/]+/i.test(path)
      || /^\/stories\/[^/]+\/[^/]+/i.test(path),
    youtube: () => url.hostname.endsWith('youtu.be')
      ? /^\/[^/]+\/?$/.test(path)
      : /^\/(?:shorts|live|embed|v)\/[^/]+/i.test(path) || (path === '/watch' && url.searchParams.get('v')),
    facebook: () => url.hostname.endsWith('fb.watch')
      ? /^\/[^/]+\/?$/.test(path)
      : /\/(?:posts|videos|reels?|photos|stories|permalink|share)\/[^/]+/i.test(path)
        || (/^\/(?:watch|video(?:\.php)?)\/?$/i.test(path) && url.searchParams.get('v'))
        || (/^\/(?:photo(?:\.php)?|permalink\.php|story\.php)\/?$/i.test(path)
          && (url.searchParams.get('fbid') || url.searchParams.get('story_fbid'))),
  }[platform.id]()

  if (!isPost) return `Open your ${platform.label} post and copy its direct link.`
}

function validate(details: Details, chosen: PromotionPlatform[], links: Record<PromotionPlatform, string>): Errors {
  const errors: Errors = {}
  if (!details.name) errors.name = 'Enter your full name.'
  else if (details.name.length > 100) errors.name = 'Enter a name with 100 characters or fewer.'
  if (!/^[6-9]\d{9}$/.test(details.mobile)) errors.mobile = 'Enter a 10-digit Indian mobile number starting with 6, 7, 8 or 9.'
  if (details.email.length > 254 || !EMAIL_PATTERN.test(details.email)) errors.email = 'Enter a valid email address.'
  if (!details.orderId) errors.orderId = 'Enter the Order ID from your confirmation email.'
  else if (!ORDER_NUMBER.test(details.orderId) && !LEGACY_ORDER_ID.test(details.orderId)) {
    errors.orderId = 'Use the Order ID exactly as it appears in your confirmation email.'
  }
  if (!chosen.length) errors.platforms = 'Choose at least one platform where you posted.'
  for (const platform of PLATFORMS) {
    if (!chosen.includes(platform.id)) continue
    const error = linkError(platform, links[platform.id])
    if (error) errors[platform.id] = error
  }
  return errors
}

const emptyLinks = { instagram: '', youtube: '', facebook: '' }

function PromotionForm() {
  const { session } = useAuth()
  const customer = session?.customer
  const initialDetails = (): Details => ({
    name: customer?.name ?? '',
    mobile: customer?.mobile_number ?? '',
    email: customer?.email ?? '',
    orderId: '',
  })
  const [details, setDetails] = useState(initialDetails)
  const [links, setLinks] = useState(emptyLinks)
  const [chosen, setChosen] = useState<PromotionPlatform[]>([])
  const [errors, setErrors] = useState<Errors>({})
  const [submitError, setSubmitError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [receipt, setReceipt] = useState<{ email: string; reference?: string } | null>(null)
  const pending = useRef(false)
  const panel = useRef<HTMLDivElement>(null)
  const focusTarget = useRef('')

  useEffect(() => {
    if (submitting || !focusTarget.current) return
    const target = document.getElementById(focusTarget.current)
    focusTarget.current = ''
    if (!target) return
    target.focus({ preventScroll: true })
    const bounds = target.getBoundingClientRect()
    const headerHeight = Number.parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0
    if (bounds.top < headerHeight || bounds.bottom > window.innerHeight - 24) {
      target.scrollIntoView({ block: 'center' })
    }
  }, [errors, receipt, submitError, submitting])

  const setField = (field: DetailField, value: string) => {
    setDetails((current) => ({ ...current, [field]: value }))
    setErrors((current) => ({ ...current, [field]: undefined }))
    setSubmitError('')
  }

  const selectPlatform = (id: PromotionPlatform, checked: boolean) => {
    setChosen((current) => PLATFORMS
      .filter((platform) => platform.id === id ? checked : current.includes(platform.id))
      .map((platform) => platform.id))
    setErrors((current) => ({ ...current, platforms: undefined, [id]: undefined }))
    setSubmitError('')
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending.current || receipt) return

    const values = {
      name: details.name.trim(),
      mobile: details.mobile.replace(/[\s()-]/g, '').replace(/^\+91(?=\d{10}$)/, ''),
      email: details.email.trim(),
      orderId: details.orderId.trim().replace(/^#/, ''),
    }
    const found = validate(values, chosen, links)
    const first = Object.keys(found)[0]
    setErrors(found)
    setSubmitError('')
    if (first) {
      focusTarget.current = first === 'platforms' ? 'promo-platform-instagram' : `promo-${first}`
      return
    }

    pending.current = true
    setSubmitting(true)
    try {
      const result = await submitPromotion({
        full_name: values.name,
        mobile_number: values.mobile,
        email_id: values.email,
        order_id: ORDER_NUMBER.test(values.orderId) ? values.orderId.toUpperCase() : values.orderId.toLowerCase(),
        platforms: chosen.map((platform) => ({ platform, link: links[platform].trim() })),
      })
      if (!result || (typeof result.message !== 'string' && typeof result.promotion_id !== 'string')) {
        throw new Error('The store returned an unexpected response. Check with customer support before submitting again.')
      }
      focusTarget.current = 'promo-confirmation'
      setReceipt({
        email: values.email,
        reference: typeof result.promotion_id === 'string' ? result.promotion_id.trim() : undefined,
      })
    } catch (error) {
      pending.current = false
      const message = error instanceof Error ? error.message : 'Your submission could not be sent. Please try again.'
      if (error instanceof ApiError && error.status === 404 && message.includes('Order ID')) {
        focusTarget.current = 'promo-orderId'
        setErrors({ orderId: 'Check your Order ID and use the email or mobile number you placed the order with.' })
      } else {
        focusTarget.current = 'promo-submit-error'
        setSubmitError(message)
      }
    } finally {
      setSubmitting(false)
    }
  }

  function startOver() {
    pending.current = false
    focusTarget.current = 'promo-name'
    setDetails(initialDetails())
    setChosen([])
    setLinks(emptyLinks)
    setErrors({})
    setSubmitError('')
    setReceipt(null)
    panel.current?.scrollIntoView({ block: 'start' })
  }

  function field(name: DetailField, label: string, props: ComponentPropsWithoutRef<'input'>, hint?: string) {
    const error = errors[name]
    return (
      <div className="promo-field">
        <label htmlFor={`promo-${name}`}>{label}</label>
        <input
          {...props}
          id={`promo-${name}`}
          name={name}
          required
          value={details[name]}
          onChange={(event) => setField(name, event.target.value)}
          aria-invalid={!!error}
          aria-describedby={error ? `promo-${name}-error` : hint ? `promo-${name}-hint` : undefined}
        />
        {error
          ? <p className="promo-field-error" id={`promo-${name}-error`}>{error}</p>
          : hint && <p className="promo-field-hint" id={`promo-${name}-hint`}>{hint}</p>}
      </div>
    )
  }

  return (
    <div className="promo-form-panel" id="promo-form" ref={panel}>
      {receipt ? (
        <div className="promo-confirmation" role="status">
          <span className="promo-confirmation__mark"><CheckIcon size={24} /></span>
          <h2 id="promo-confirmation" tabIndex={-1}>Your post has been submitted!</h2>
          <p>We've received your submission. Our team will review your order and post. Once approved, your reward coupon will be sent to your registered email address.</p>
          <dl className="promo-confirmation__receipt">
            <div><dt>Coupon delivery email</dt><dd>{receipt.email}</dd></div>
            {receipt.reference && <div><dt>Submission reference</dt><dd>{receipt.reference}</dd></div>}
          </dl>
          <div className="promo-confirmation__actions">
            <Link to="/shop">Continue shopping <ArrowIcon size={16} /></Link>
            <button type="button" onClick={startOver}>Submit another order</button>
          </div>
        </div>
      ) : (
        <form className="promo-form" onSubmit={submit} noValidate aria-labelledby="promo-form-title">
          <fieldset className="promo-form__group" disabled={submitting}>
            <legend id="promo-form-title">Customer Information</legend>
            <div className="promo-fields">
              {field('name', 'Full Name', { autoComplete: 'name', placeholder: 'Your name' })}
              {field('mobile', 'Mobile Number', { type: 'tel', autoComplete: 'tel-national', placeholder: '10-digit mobile number' })}
              {field('email', 'Email Address', { type: 'email', autoComplete: 'email', placeholder: 'you@example.com' }, 'Use an inbox you can access.')}
              {field('orderId', 'Order ID', { autoComplete: 'off', spellCheck: false, autoCapitalize: 'characters', placeholder: 'e.g. SWSK8P4X9M2' }, 'Find it in your confirmation email or My Orders.')}
            </div>
          </fieldset>

          <fieldset className="promo-form__group promo-form__social" disabled={submitting} aria-describedby="promo-platforms-hint">
            <legend>Social Media Post Information</legend>
            <p className="promo-field-hint" id="promo-platforms-hint">Select each platform you posted on and paste one link per platform.</p>
            <div className="promo-platforms">
              {PLATFORMS.map(({ id, label, Icon }) => (
                <label className="promo-platform" key={id}>
                  <input
                    id={`promo-platform-${id}`}
                    type="checkbox"
                    name="platforms"
                    value={id}
                    checked={chosen.includes(id)}
                    onChange={(event) => selectPlatform(id, event.target.checked)}
                    aria-invalid={!!errors.platforms}
                    aria-describedby={errors.platforms ? 'promo-platforms-error' : undefined}
                  />
                  <span className={`promo-social-icon promo-social-icon--${id}`}><Icon size={19} /></span>
                  <span>{label}</span>
                  <span className="promo-platform__check" aria-hidden><CheckIcon size={12} /></span>
                </label>
              ))}
            </div>
            {errors.platforms && <p className="promo-field-error" id="promo-platforms-error">{errors.platforms}</p>}
            {PLATFORMS.filter(({ id }) => chosen.includes(id)).map(({ id, field: label, placeholder }) => (
              <div className="promo-field promo-post-link" key={id}>
                <label htmlFor={`promo-${id}`}>{label}</label>
                <input
                  id={`promo-${id}`}
                  type="url"
                  name={id}
                  autoComplete="off"
                  spellCheck={false}
                  placeholder={placeholder}
                  value={links[id]}
                  required
                  onChange={(event) => {
                    setLinks((current) => ({ ...current, [id]: event.target.value }))
                    setErrors((current) => ({ ...current, [id]: undefined }))
                    setSubmitError('')
                  }}
                  aria-invalid={!!errors[id]}
                  aria-describedby={errors[id] ? `promo-${id}-error` : undefined}
                />
                {errors[id] && <p className="promo-field-error" id={`promo-${id}-error`}>{errors[id]}</p>}
              </div>
            ))}
          </fieldset>

          {submitError && <p className="promo-submit-error" id="promo-submit-error" tabIndex={-1} role="alert">{submitError}</p>}
          <div className="promo-form__actions">
            <button className="brand-button promo-submit" type="submit" disabled={submitting} aria-busy={submitting}>
              {submitting ? 'Submitting…' : 'Submit for Verification'}
              {submitting ? <span className="promo-spinner" aria-hidden /> : <ArrowIcon size={17} />}
            </button>
            <p className="promo-field-hint" role="status">{submitting ? 'Sending your post for review.' : ''}</p>
            <p className="promo-privacy"><LockIcon size={13} /> Your details are only used to verify your order and deliver your coupon.</p>
          </div>
        </form>
      )}
    </div>
  )
}

function CouponPreview({ compact = false }: { compact?: boolean }) {
  return (
    <figure className={`promo-voucher${compact ? ' promo-voucher--compact' : ''}`}>
      <div className="promo-voucher__body">
        <p className="promo-voucher__brand">Swahasree Foods</p>
        <p className="promo-voucher__title">Thank-you coupon</p>
        <code aria-label="Sample code, SWA followed by six masked characters">SWA-••••••</code>
      </div>
      <div className="promo-voucher__stub" aria-hidden><span><GiftIcon size={compact ? 20 : 29} /></span></div>
      <figcaption>Sample coupon preview</figcaption>
    </figure>
  )
}

export function PromoteUsPage() {
  usePageMeta({
    title: 'Promote us & earn a coupon',
    description: 'Share your Swahasree Foods order on Instagram, YouTube or Facebook and submit your post for a reward coupon after verification.',
  })
  const page = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        entry.target.classList.add('promo-revealed')
        observer.unobserve(entry.target)
      }
    }, { threshold: 0.06 })
    page.current?.querySelectorAll('[data-promo-reveal]').forEach((item) => observer.observe(item))
    return () => observer.disconnect()
  }, [])

  return (
    <div className="promo-page" ref={page}>
      <section className="promo-entry" aria-labelledby="promo-title">
        <div className="promo-width">
          <header className="promo-intro">
            <p className="promo-eyebrow">Swahasree Foods Rewards</p>
            <h1 id="promo-title">Share Your Experience. Earn a Little Thank You.</h1>
            <p>Loved your Swahasree Foods order? Share it on Instagram, YouTube, or Facebook, submit your post below, and receive a special coupon after verification.</p>
          </header>
          <div className="promo-entry__grid">
            <PromotionForm />
            <aside className="promo-aside" aria-labelledby="promo-aside-title">
              <CouponPreview compact />
              <h2 id="promo-aside-title">From your post to your inbox</h2>
              <ul role="list">
                <li><CheckIcon size={17} /><span>Our team checks your order and post.</span></li>
                <li><MailIcon size={17} /><span>After approval, we email your coupon to the address you provide.</span></li>
                <li><GiftIcon size={17} /><span>One submission per eligible order.</span></li>
              </ul>
            </aside>
          </div>
        </div>
      </section>

      <section className="promo-width promo-section" id="promo-how" aria-labelledby="promo-steps-title">
        <h2 className="promo-heading" id="promo-steps-title">How It Works</h2>
        <p className="promo-lead">Four simple steps from sharing your favourite flavours to receiving your reward.</p>
        <ol className="promo-steps" role="list" data-promo-reveal>
          {STEPS.map(({ title, text }, index) => (
            <li key={title}>
              <span className="promo-steps__number" aria-hidden>{String(index + 1).padStart(2, '0')}</span>
              <div><h3>{title}</h3><p>{text}</p></div>
            </li>
          ))}
        </ol>
      </section>

      <section className="promo-reward" aria-labelledby="promo-reward-title">
        <div className="promo-width promo-section promo-reward__layout">
          <div>
            <h2 className="promo-heading" id="promo-reward-title">A Little Thank You, Delivered to Your Inbox.</h2>
            <p className="promo-lead">Here’s what happens once you submit your post.</p>
            <ol className="promo-delivery">
              <li>Our team reviews your submission form and verifies your order and post. Once we approve your submission, we email the discount coupon code to the address you entered in the form.</li>
              <li>Apply your coupon to a future eligible order according to the terms that come with it.</li>
            </ol>
          </div>
          <div className="promo-reward__preview" data-promo-reveal><CouponPreview /></div>
        </div>
      </section>

      <section className="promo-width promo-section" aria-labelledby="promo-examples-title">
        <h2 className="promo-heading" id="promo-examples-title">What Should You Share?</h2>
        <p className="promo-lead">Your real experience is what matters most.</p>
        <ul className="promo-examples" role="list">
          {PLATFORMS.map(({ id, label, Icon, example }) => (
            <li key={id}>
              <h3><span className={`promo-social-icon promo-social-icon--${id}`}><Icon size={20} /></span>{label}</h3>
              <p>{example}</p>
            </li>
          ))}
        </ul>
        <p className="promo-examples__ideas">Try a product unboxing, a pickle tasting, a serving suggestion, a genuine review, or a photo of a meal you made.</p>
        <p className="promo-examples__note">Honest experiences are welcome. You do not need to provide a positive review to be considered.</p>
      </section>

      <section className="promo-guidelines" aria-labelledby="promo-guidelines-title">
        <div className="promo-width promo-section">
          <h2 className="promo-heading" id="promo-guidelines-title">Before You Submit</h2>
          <ul className="promo-guidelines__list" role="list">
            {GUIDELINES.map((rule) => <li key={rule}><CheckIcon size={16} /><span>{rule}</span></li>)}
          </ul>
        </div>
      </section>

      <section className="promo-width promo-section promo-faq" aria-labelledby="promo-faq-title">
        <h2 className="promo-heading" id="promo-faq-title">Good to Know</h2>
        <div className="promo-faq__list">
          {FAQS.map(({ question, answer }) => (
            <details key={question}>
              <summary>{question}<span className="promo-faq__icon" aria-hidden><PlusIcon size={17} /><MinusIcon size={17} /></span></summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="promo-support" aria-labelledby="promo-support-title">
        <div className="promo-width promo-support__layout">
          <div>
            <h2 id="promo-support-title">Need a hand with your submission?</h2>
            <p>Include your Order ID when you contact us so we can help.</p>
          </div>
          <a href={`mailto:${SUPPORT_EMAIL}`}><MailIcon size={17} />{SUPPORT_EMAIL}</a>
        </div>
      </section>
    </div>
  )
}
