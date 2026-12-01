import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router'
import { ArrowIcon, CheckIcon, EditIcon, FacebookIcon, GiftIcon, InstagramIcon, MailIcon, YouTubeIcon } from '../components/Icons'
import { BrandButton } from '../components/ui'
import { submitPromotion, type PromotionPlatform } from '../lib/api'
import { SUPPORT_EMAIL } from '../lib/format'
import { usePageMeta } from '../lib/seo'
import { useAuth } from '../state/auth'

type Details = { name: string; email: string; mobile: string; orderId: string }
type DetailField = keyof Details
type Errors = Partial<Record<DetailField | 'platforms' | PromotionPlatform, string>>

const PLATFORMS: { id: PromotionPlatform; label: string; icon: ReactNode; hosts: string[]; example: string; hint: string }[] = [
  { id: 'instagram', label: 'Instagram', icon: <InstagramIcon size={20} />, hosts: ['instagram.com', 'instagr.am'], example: 'https://www.instagram.com/p/…', hint: 'Post, reel or story highlight' },
  { id: 'youtube', label: 'YouTube', icon: <YouTubeIcon size={20} />, hosts: ['youtube.com', 'youtu.be'], example: 'https://youtu.be/…', hint: 'Video, short or review' },
  { id: 'facebook', label: 'Facebook', icon: <FacebookIcon size={20} />, hosts: ['facebook.com', 'fb.com', 'fb.watch'], example: 'https://www.facebook.com/…', hint: 'Post, reel or group share' },
]

const STEPS = [
  { title: 'Enjoy your order', text: 'Open the jar, cook with it, serve it — whatever feels natural to you.' },
  { title: 'Share it publicly', text: 'Post a photo, reel or video on Instagram, YouTube or Facebook.' },
  { title: 'Send us the link', text: 'Fill in the form below with your order ID and post links.' },
  { title: 'Get your coupon', text: 'Once we verify your post, we email a discount coupon for your next order.' },
]

const GUIDELINES = [
  'The post must be public and stay up until we have checked it.',
  'A Swahasree product should be clearly visible or mentioned.',
  'Use the email or mobile number you placed the order with.',
  'One submission per order — add every platform you posted on.',
]

const FAQS = [
  { q: 'How long does verification take?', a: 'Our team reviews submissions by hand, usually within a few working days. The coupon arrives at the email address you give here.' },
  { q: 'Do I need a large following?', a: 'No. Honest posts from everyday customers matter to us as much as any creator’s.' },
  { q: 'Does the post have to be positive?', a: 'We ask only that it is genuine. Tell people what you actually thought.' },
  { q: 'Where do I find my order ID?', a: 'It is in your order confirmation email and under My orders in your account.' },
]

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function linkError(platform: (typeof PLATFORMS)[number], value: string): string | undefined {
  const link = value.trim()
  if (!link) return `Paste the link to your ${platform.label} post`
  let host: string
  try {
    const url = new URL(link)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error()
    host = url.hostname.toLowerCase()
  } catch {
    return 'Enter the full link, starting with https://'
  }
  // Same rule as the backend: the link must be on the platform it's listed under.
  if (!platform.hosts.some((h) => host === h || host.endsWith(`.${h}`))) return `This doesn't look like a ${platform.label} link`
  return undefined
}

/**
 * Promote us: customers who share their order on social media send the links here. The team checks
 * each post (admin panel → Product promotions) and emails a discount coupon once it's verified.
 */
export function PromoteUsPage() {
  usePageMeta({
    title: 'Promote us & earn a coupon',
    description: 'Share your Swahasree order on Instagram, YouTube or Facebook and get a discount coupon for your next order once we verify your post.',
  })
  const { session } = useAuth()
  const customer = session?.customer
  const emptyDetails = (): Details => ({
    name: customer?.name ?? '',
    email: customer?.email ?? '',
    mobile: customer?.mobile_number ?? '',
    orderId: '',
  })
  const [details, setDetails] = useState<Details>(emptyDetails)
  const [chosen, setChosen] = useState<PromotionPlatform[]>([])
  const [links, setLinks] = useState<Record<PromotionPlatform, string>>({ instagram: '', youtube: '', facebook: '' })
  const [errors, setErrors] = useState<Errors>({})
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const cardRef = useRef<HTMLDivElement>(null)
  const doneRef = useRef<HTMLHeadingElement>(null)
  const linkRefs = useRef<Partial<Record<PromotionPlatform, HTMLInputElement | null>>>({})

  useEffect(() => {
    if (!sentTo) return
    cardRef.current?.scrollIntoView({ block: 'start' })
    doneRef.current?.focus({ preventScroll: true })
  }, [sentTo])

  const clearError = (key: keyof Errors) => {
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }))
  }

  const set = (field: DetailField, value: string) => {
    setDetails((d) => ({ ...d, [field]: value }))
    clearError(field)
  }

  const toggle = (id: PromotionPlatform) => {
    const on = !chosen.includes(id)
    // Kept in the PLATFORMS order, so the link boxes don't jump around.
    setChosen((c) => PLATFORMS.map((p) => p.id).filter((p) => (p === id ? on : c.includes(p))))
    clearError('platforms')
    clearError(id)
    if (on) requestAnimationFrame(() => linkRefs.current[id]?.focus())
  }

  const validate = (): Errors => {
    const found: Errors = {}
    if (!details.name.trim()) found.name = 'Enter your full name'
    if (!EMAIL_PATTERN.test(details.email.trim())) found.email = 'Enter a valid email address'
    if (!/^[6-9]\d{9}$/.test(details.mobile)) found.mobile = 'Enter a 10-digit mobile number starting with 6, 7, 8 or 9'
    if (!details.orderId.trim()) found.orderId = 'Enter the order ID from your confirmation email'
    if (!chosen.length) found.platforms = 'Choose at least one platform where you posted'
    for (const platform of PLATFORMS) {
      if (chosen.includes(platform.id)) {
        const problem = linkError(platform, links[platform.id])
        if (problem) found[platform.id] = problem
      }
    }
    return found
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const found = validate()
    setErrors(found)
    const first = Object.keys(found)[0] as keyof Errors | undefined
    if (first) {
      document.getElementById(first === 'platforms' ? 'promo-platform-instagram' : `promo-${first}`)?.focus()
      return
    }
    setSubmitting(true)
    setSubmitError(null)
    try {
      await submitPromotion({
        full_name: details.name.trim(),
        email_id: details.email.trim(),
        mobile_number: details.mobile,
        order_id: details.orderId.trim(),
        platforms: chosen.map((platform) => ({ platform, link: links[platform].trim() })),
      })
      setSentTo(details.email.trim())
    } catch (err) {
      setSubmitError((err as Error).message)
    } finally {
      setSubmitting(false)
    }
  }

  const startOver = () => {
    setDetails(emptyDetails())
    setChosen([])
    setLinks({ instagram: '', youtube: '', facebook: '' })
    setErrors({})
    setSentTo(null)
    requestAnimationFrame(() => cardRef.current?.focus())
  }

  const field = (name: DetailField, label: string, props: Record<string, unknown> = {}, hint?: string) => (
    <div className={`field${errors[name] ? ' field--error' : ''}`}>
      <label htmlFor={`promo-${name}`}>{label}</label>
      <input
        id={`promo-${name}`}
        required
        value={details[name]}
        onChange={(e) => set(name, e.target.value)}
        aria-invalid={!!errors[name]}
        aria-describedby={errors[name] ? `promo-${name}-error` : hint ? `promo-${name}-hint` : undefined}
        {...props}
      />
      {errors[name] ? (
        <p className="field__error" id={`promo-${name}-error`}>{errors[name]}</p>
      ) : hint && (
        <p className="field__hint" id={`promo-${name}-hint`}>{hint}</p>
      )}
    </div>
  )

  const form = (
    <form className="enquiry-form" onSubmit={submit} noValidate aria-labelledby="promo-form-title">
      <div className="enquiry-form__head">
        <h2 id="promo-form-title">Submit your post</h2>
        <p>Tell us which order you shared and where. We’ll check it and email your coupon.</p>
      </div>

      <fieldset className="enquiry-form__group">
        <legend>Your details</legend>
        <div className="field-row">
          {field('name', 'Full name', { autoComplete: 'name' })}
          {field('mobile', 'Mobile number', {
            type: 'tel',
            autoComplete: 'tel-national',
            inputMode: 'numeric',
            maxLength: 10,
            placeholder: '10-digit number',
            onChange: (e: { target: { value: string } }) => set('mobile', e.target.value.replace(/\D/g, '').slice(0, 10)),
          })}
        </div>
        <div className="field-row">
          {field('email', 'Email address', { type: 'email', autoComplete: 'email', placeholder: 'you@example.com' }, 'Your coupon will be sent here.')}
          {field('orderId', 'Order ID', { autoComplete: 'off', spellCheck: false }, 'From your confirmation email or My orders.')}
        </div>
      </fieldset>

      <fieldset className="enquiry-form__group" aria-describedby={errors.platforms ? 'promo-platforms-error' : 'promo-platforms-hint'}>
        <legend>Where did you post?</legend>
        <p className="field__hint promo-platforms__hint" id="promo-platforms-hint">Choose every platform you shared on, then paste the link to each post.</p>
        <div className="promo-platforms" role="group" aria-label="Platforms">
          {PLATFORMS.map(({ id, label, icon, hint }) => {
            const on = chosen.includes(id)
            return (
              <label key={id} className={`promo-platform promo-platform--${id}${on ? ' is-on' : ''}`} htmlFor={`promo-platform-${id}`}>
                <input id={`promo-platform-${id}`} type="checkbox" checked={on} onChange={() => toggle(id)} />
                <span className="promo-platform__icon">{icon}</span>
                <span className="promo-platform__text">
                  <strong>{label}</strong>
                  <small>{hint}</small>
                </span>
                <span className="promo-platform__check" aria-hidden>{on && <CheckIcon size={14} />}</span>
              </label>
            )
          })}
        </div>
        {errors.platforms && <p className="field__error" id="promo-platforms-error" role="alert">{errors.platforms}</p>}

        {PLATFORMS.filter((p) => chosen.includes(p.id)).map(({ id, label, icon, example }) => (
          <div key={id} className={`field promo-link${errors[id] ? ' field--error' : ''}`}>
            <label htmlFor={`promo-${id}`}>
              <span className="promo-link__icon">{icon}</span> {label} post link
            </label>
            <input
              ref={(el) => { linkRefs.current[id] = el }}
              id={`promo-${id}`}
              type="url"
              inputMode="url"
              autoComplete="off"
              spellCheck={false}
              placeholder={example}
              value={links[id]}
              onChange={(e) => { setLinks((l) => ({ ...l, [id]: e.target.value })); clearError(id) }}
              aria-invalid={!!errors[id]}
              aria-describedby={errors[id] ? `promo-${id}-error` : undefined}
            />
            {errors[id] && <p className="field__error" id={`promo-${id}-error`}>{errors[id]}</p>}
          </div>
        ))}
      </fieldset>

      {submitError && <p className="notice notice--warn" role="alert">{submitError}</p>}

      <div className="enquiry-form__actions">
        <BrandButton type="submit" disabled={submitting} busy={submitting}>Submit for verification</BrandButton>
        <p className="enquiry-form__hint">We only use these details to verify your order and send your coupon.</p>
      </div>
    </form>
  )

  const done = (
    <div className="enquiry-done" role="status">
      <span className="enquiry-done__icon"><CheckIcon size={28} /></span>
      <h2 ref={doneRef} tabIndex={-1}>Thank you for sharing</h2>
      <p>
        We’ve received your post links. Once our team has checked them, your discount coupon will be emailed to{' '}
        <strong>{sentTo}</strong>.
      </p>
      <div className="enquiry-done__links">
        <Link to="/shop" className="text-button">Continue shopping</Link>
        <button type="button" className="text-button" onClick={startOver}>Submit another order</button>
      </div>
    </div>
  )

  return (
    <div className="bulk promo">
      <section className="bulk-hero promo-hero" aria-labelledby="promo-title">
        <div className="container">
          <nav className="breadcrumbs promo-hero__crumbs" aria-label="Breadcrumb">
            <Link to="/">Home</Link>
            <span aria-hidden>/</span>
            <span aria-current="page">Promote us</span>
          </nav>
          <div className="bulk-hero__grid">
            <div className="bulk-hero__intro">
              <p className="bulk-hero__eyebrow">Swahasree Foods <span aria-hidden>•</span> Share &amp; Save</p>
              <h1 id="promo-title" className="bulk-hero__title">Share the flavours you love. We’ll thank you with a coupon.</h1>
              <p className="bulk-hero__lead">
                Post about your Swahasree order on Instagram, YouTube or Facebook and send us the link. Once we’ve verified your post, we’ll email you a discount coupon for your next order.
              </p>
              <div className="bulk-hero__actions">
                <a href="#promo-form" className="bulk-hero__cta">Submit your post <ArrowIcon size={17} /></a>
                <a href="#promo-how" className="bulk-hero__alt">How it works</a>
              </div>
              <ul className="promo-hero__platforms" aria-label="Platforms we accept">
                <li><InstagramIcon size={18} /> Instagram</li>
                <li><YouTubeIcon size={18} /> YouTube</li>
                <li><FacebookIcon size={18} /> Facebook</li>
              </ul>
            </div>

            <figure className="promo-ticket" aria-label="Example of the coupon you receive">
              <img src="/brand/avakaya-mango.webp" alt="" width={720} height={720} loading="eager" decoding="async" />
              <div className="promo-ticket__body">
                <p className="promo-ticket__kicker"><GiftIcon size={16} /> Thank-you coupon</p>
                <p className="promo-ticket__title">Extra savings on your next order</p>
                <div className="promo-ticket__code" aria-hidden>
                  <span>SWA</span><span>••••</span><span>••</span>
                </div>
                <figcaption>Emailed to you after your post is verified</figcaption>
              </div>
            </figure>
          </div>
        </div>
      </section>

      <section id="promo-how" className="container promo-steps" aria-labelledby="promo-steps-title">
        <h2 id="promo-steps-title" className="bulk__heading">How it works</h2>
        <ol className="promo-steps__list" role="list">
          {STEPS.map(({ title, text }, i) => (
            <li key={title}>
              <span className="promo-steps__num" aria-hidden>{String(i + 1).padStart(2, '0')}</span>
              <h3>{title}</h3>
              <p>{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="bulk-body promo-body" aria-labelledby="promo-form-title">
        <div className="container promo-body__grid">
          <div id="promo-form" ref={cardRef} className="bulk-card" tabIndex={-1}>
            {sentTo ? done : form}
          </div>

          <aside className="promo-aside" aria-labelledby="promo-rules-title">
            <div className="promo-aside__panel">
              <h2 id="promo-rules-title"><EditIcon size={18} /> Before you submit</h2>
              <ul role="list">
                {GUIDELINES.map((rule) => (
                  <li key={rule}><CheckIcon size={16} /> <span>{rule}</span></li>
                ))}
              </ul>
            </div>
            <div className="promo-aside__panel promo-aside__panel--quiet">
              <h2><MailIcon size={18} /> Questions?</h2>
              <p>Write to us at <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> with your order ID.</p>
            </div>
          </aside>
        </div>
      </section>

      <section className="container promo-faq" aria-labelledby="promo-faq-title">
        <h2 id="promo-faq-title" className="bulk__heading">Good to know</h2>
        <div className="promo-faq__list">
          {FAQS.map(({ q, a }) => (
            <details key={q}>
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  )
}
