import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Link } from 'react-router'
import { ArrowIcon, BulkIcon, CalendarIcon, CheckIcon, EditIcon, HandshakeIcon, MailIcon, PhoneIcon, TruckIcon, WhatsAppIcon } from '../components/Icons'
import { BrandButton } from '../components/ui'
import { PasteCodeButton } from '../components/PasteCodeButton'
import { sendEnquiry, sendEnquiryCode, verifyEnquiryEmail } from '../lib/api'
import { SUPPORT_EMAIL, SUPPORT_PHONE, SUPPORT_PHONE_DISPLAY, WHATSAPP_DISPLAY, WHATSAPP_URL } from '../lib/format'
import { usePageMeta } from '../lib/seo'

type Draft = { name: string; email: string; mobile: string; comments: string }
type Field = keyof Draft

const EMPTY_DRAFT: Draft = { name: '', email: '', mobile: '', comments: '' }

const BENEFITS = [
  { icon: <BulkIcon size={22} />, title: 'Flexible quantities', text: 'Choose pack sizes and quantities that suit your business or event.' },
  { icon: <HandshakeIcon />, title: 'Dedicated order support', text: 'Get help selecting products and planning your order.' },
  { icon: <CalendarIcon />, title: 'Delivery planning', text: 'Confirm delivery options for your city and schedule.' },
  { icon: <TruckIcon size={22} />, title: 'Repeat orders', text: 'Arrange regular supply for your kitchen or retail shelves.' },
]

const STEPS = [
  { icon: <MailIcon size={20} />, title: 'Verify Your Email', text: 'Enter the six-digit code we send to your inbox.' },
  { icon: <EditIcon size={20} />, title: 'Share Requirements', text: 'List your products, quantities, delivery city and date.' },
  { icon: <CheckIcon size={20} />, title: 'Receive Your Quote', text: 'Our team emails pricing and delivery options.' },
]

// idle: not checked yet; sent: a code is on its way; verified: the code matched this email.
type EmailCheck = 'idle' | 'sent' | 'verified'

// The backend lets a new code go out once a minute.
const RESEND_SECONDS = 60
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// Same rules as the address form, checked here so mistakes show next to the field.
function validate(d: Draft): Partial<Record<Field, string>> {
  const errors: Partial<Record<Field, string>> = {}
  if (!d.name.trim()) errors.name = 'Enter your name'
  if (!EMAIL_PATTERN.test(d.email.trim())) errors.email = 'Enter a valid email address'
  if (!/^[6-9]\d{9}$/.test(d.mobile)) errors.mobile = 'Enter a 10-digit mobile number starting with 6, 7, 8 or 9'
  if (!d.comments.trim()) errors.comments = 'Tell us which products and how much you need'
  return errors
}

/**
 * Bulk orders (shops, restaurants, events): an enquiry form rather than the cart. The email is
 * confirmed with a 6-digit code first, so replies reach a real inbox; "Send enquiry" stays off until then.
 */
export function BulkOrdersPage() {
  usePageMeta({
    title: 'Bulk orders',
    description: 'Enquire about bulk Swahasree Foods products for restaurants, shops, caterers and events.',
  })
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT)
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({})
  const [check, setCheck] = useState<EmailCheck>('idle')
  const [code, setCode] = useState('')
  const [codeError, setCodeError] = useState<string | null>(null)
  const [codeNote, setCodeNote] = useState<string | null>(null)
  const [sendingCode, setSendingCode] = useState(false)
  const [verifying, setVerifying] = useState(false)
  const [cooldown, setCooldown] = useState(0)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const codeRef = useRef<HTMLInputElement>(null)
  const cardRef = useRef<HTMLDivElement>(null)
  const doneRef = useRef<HTMLHeadingElement>(null)
  const verified = check === 'verified'

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = setTimeout(() => setCooldown((s) => s - 1), 1000)
    return () => clearTimeout(timer)
  }, [cooldown])

  useEffect(() => {
    if (!sent) return
    cardRef.current?.scrollIntoView({ block: 'start' })
    doneRef.current?.focus({ preventScroll: true })
  }, [sent])

  const set = (field: Field, value: string) => {
    setDraft((d) => ({ ...d, [field]: value }))
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }))
  }

  // A confirmed (or pending) check belongs to the address it was made for; a new address starts over.
  const setEmail = (value: string) => {
    set('email', value)
    if (check !== 'idle') resetCheck()
  }

  const resetCheck = () => {
    setCheck('idle')
    setCode('')
    setCodeError(null)
    setCodeNote(null)
  }

  const requestCode = async () => {
    const email = draft.email.trim()
    if (!EMAIL_PATTERN.test(email)) {
      setErrors((e) => ({ ...e, email: 'Enter a valid email address' }))
      document.getElementById('enquiry-email')?.focus()
      return
    }
    setSendingCode(true)
    setCodeError(null)
    try {
      const result = await sendEnquiryCode(email)
      setCheck('sent')
      setCode('')
      setCodeNote(result.message)
      setCooldown(RESEND_SECONDS)
      requestAnimationFrame(() => codeRef.current?.focus())
    } catch (err) {
      setErrors((e) => ({ ...e, email: (err as Error).message }))
    } finally {
      setSendingCode(false)
    }
  }

  const confirmCode = async () => {
    if (!/^\d{6}$/.test(code)) {
      setCodeError('Enter the 6-digit code from the email')
      codeRef.current?.focus()
      return
    }
    setVerifying(true)
    setCodeError(null)
    try {
      await verifyEnquiryEmail(draft.email.trim(), code)
      setCheck('verified')
      setCodeNote(null)
    } catch (err) {
      setCodeError((err as Error).message)
      codeRef.current?.focus()
    } finally {
      setVerifying(false)
    }
  }

  // Enter in the email or code box runs that step, not the whole form.
  const onEmailKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return
    e.preventDefault()
    if (check === 'idle' && !sendingCode) void requestCode()
  }
  const onCodeKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return
    e.preventDefault()
    if (!verifying) void confirmCode()
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const found = validate(draft)
    setErrors(found)
    if (Object.keys(found).length) {
      document.getElementById(`enquiry-${Object.keys(found)[0]}`)?.focus()
      return
    }
    if (!verified) return
    setSubmitting(true)
    setSubmitError(null)
    try {
      await sendEnquiry({
        name: draft.name.trim(),
        email_id: draft.email.trim(),
        mobile_number: draft.mobile,
        subject: 'Bulk order',
        comments: draft.comments.trim() || null,
      })
      setSent(true)
    } catch (err) {
      setSubmitError((err as Error).message)
    } finally {
      setSubmitting(false)
    }
  }

  const startOver = () => {
    setDraft(EMPTY_DRAFT)
    resetCheck()
    setSent(false)
    requestAnimationFrame(() => cardRef.current?.focus())
  }

  const field = (name: Field, label: string, props: Record<string, unknown> = {}) => (
    <div className={`field${errors[name] ? ' field--error' : ''}`}>
      <label htmlFor={`enquiry-${name}`}>{label}</label>
      <input
        id={`enquiry-${name}`}
        required
        value={draft[name]}
        onChange={(e) => set(name, e.target.value)}
        aria-invalid={!!errors[name]}
        aria-describedby={errors[name] ? `enquiry-${name}-error` : undefined}
        {...props}
      />
      {errors[name] && <p className="field__error" id={`enquiry-${name}-error`}>{errors[name]}</p>}
    </div>
  )

  const form = (
    <form className="enquiry-form" onSubmit={submit} noValidate aria-labelledby="enquiry-title">
      <div className="enquiry-form__head">
        <h1 id="enquiry-title">Request a bulk quote</h1>
        <p>Tell us what you need and our team will reply with pricing and delivery options.</p>
      </div>

      <fieldset className="enquiry-form__group">
        <legend>Your details</legend>
        <div className="field-row">
          {field('name', 'Your name', { autoComplete: 'name' })}
          {field('mobile', 'Mobile number', {
            type: 'tel',
            autoComplete: 'tel-national',
            inputMode: 'numeric',
            maxLength: 10,
            placeholder: '10-digit number',
            onChange: (e: { target: { value: string } }) => set('mobile', e.target.value.replace(/\D/g, '').slice(0, 10)),
          })}
        </div>

        <div className={`field${errors.email ? ' field--error' : ''}`}>
          <label htmlFor="enquiry-email">Email address</label>
          <div className="email-verify">
            <input
              id="enquiry-email"
              type="email"
              autoComplete="email"
              placeholder="you@business.com"
              required
              value={draft.email}
              onChange={(e) => setEmail(e.target.value)}
              onKeyDown={onEmailKey}
              readOnly={verified}
              aria-invalid={!!errors.email}
              aria-describedby={errors.email ? 'enquiry-email-error' : check === 'idle' ? 'enquiry-email-hint' : undefined}
            />
            {verified ? (
              <span className="email-verify__done" role="status">
                <CheckIcon size={16} /> Verified
              </span>
            ) : (
              <button
                type="button"
                className="email-verify__button"
                onClick={requestCode}
                disabled={sendingCode || check === 'sent'}
              >
                {sendingCode ? 'Sending…' : check === 'sent' ? 'OTP code sent' : 'Send OTP code'}
              </button>
            )}
          </div>
          {errors.email ? (
            <p className="field__error" id="enquiry-email-error">{errors.email}</p>
          ) : check === 'idle' && (
            <p className="field__hint" id="enquiry-email-hint">We'll email you a 6-digit OTP code to confirm it's yours.</p>
          )}
          {verified && (
            <button type="button" className="text-button email-verify__change" onClick={resetCheck}>
              Use a different email
            </button>
          )}
        </div>

        {check === 'sent' && (
          <div className="code-panel" role="group" aria-labelledby="enquiry-code-label">
            <p className="code-panel__note" role="status">
              <MailIcon size={18} />
              <span>{codeNote}</span>
            </p>
            <label id="enquiry-code-label" htmlFor="enquiry-code">6-digit code</label>
            <div className="code-panel__row">
              <input
                ref={codeRef}
                id="enquiry-code"
                className="code-panel__input"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={code}
                onChange={(e) => { setCode(e.target.value.replace(/\D/g, '').slice(0, 6)); setCodeError(null) }}
                onKeyDown={onCodeKey}
                aria-invalid={!!codeError}
                aria-describedby={codeError ? 'enquiry-code-error' : undefined}
              />
              <button type="button" className="email-verify__button" onClick={confirmCode} disabled={verifying}>
                {verifying ? 'Checking…' : 'Confirm'}
              </button>
            </div>
            <PasteCodeButton onPaste={(pasted) => { setCode(pasted); setCodeError(null); codeRef.current?.focus() }} />
            {codeError && <p className="field__error" id="enquiry-code-error" role="alert">{codeError}</p>}
            <div className="code-panel__links">
              <button type="button" className="text-button" onClick={requestCode} disabled={cooldown > 0 || sendingCode}>
                {cooldown > 0 ? `Resend OTP code in ${cooldown}s` : 'Resend OTP code'}
              </button>
              <button type="button" className="text-button" onClick={resetCheck}>Change email</button>
            </div>
          </div>
        )}
      </fieldset>

      <fieldset className="enquiry-form__group">
        <legend>Order requirements</legend>

        <div className={`field${errors.comments ? ' field--error' : ''}`}>
          <label htmlFor="enquiry-comments">Products and quantities</label>
          <textarea
            id="enquiry-comments"
            required
            rows={4}
            placeholder="E.g. 20 kg of mango pickle for delivery to Hyderabad by 20 December"
            value={draft.comments}
            onChange={(e) => set('comments', e.target.value)}
            aria-invalid={!!errors.comments}
            aria-describedby={errors.comments ? 'enquiry-comments-error' : 'enquiry-comments-hint'}
          />
          {errors.comments ? (
            <p className="field__error" id="enquiry-comments-error">{errors.comments}</p>
          ) : (
            <p className="field__hint" id="enquiry-comments-hint">Products, approximate quantities, delivery city and when you need them.</p>
          )}
        </div>
      </fieldset>

      {submitError && <p className="notice notice--warn" role="alert">{submitError}</p>}

      <div className="enquiry-form__actions">
        <BrandButton type="submit" disabled={!verified || submitting} busy={submitting}>Send enquiry</BrandButton>
        <p className="enquiry-form__hint">
          {verified ? 'We’ll reply to your verified email address.' : 'Verify your email to send your enquiry.'}
        </p>
      </div>
    </form>
  )

  const done = (
    <div className="enquiry-done" role="status">
      <span className="enquiry-done__icon"><CheckIcon size={28} /></span>
      <h1 id="enquiry-title" ref={doneRef} tabIndex={-1}>Thanks, we’ve got your enquiry</h1>
      <p>Our team will reply to <strong>{draft.email.trim()}</strong> with prices and delivery details.</p>
      <div className="enquiry-done__links">
        <Link to="/shop" className="text-button">Continue shopping</Link>
        <button type="button" className="text-button" onClick={startOver}>Send another enquiry</button>
      </div>
    </div>
  )

  return (
    <div className="bulk">
      <section className="bulk-body" aria-labelledby="enquiry-title">
        <div className="container">
          <div className="bulk-body__inner">
            <nav className="breadcrumbs bulk-body__crumbs" aria-label="Breadcrumb">
              <Link to="/">Home</Link>
              <span aria-hidden>/</span>
              <span aria-current="page">Bulk orders</span>
            </nav>
            <div id="bulk-enquiry" ref={cardRef} className="bulk-card" tabIndex={-1}>
              {sent ? done : form}
            </div>
          </div>
        </div>
      </section>

      <section className="bulk-hero" aria-labelledby="bulk-title">
        <div className="container">
          <div className="bulk-hero__grid">
            <div className="bulk-hero__intro">
              <p className="bulk-hero__eyebrow">Swahasree Foods <span aria-hidden>•</span> Business &amp; Bulk Orders</p>
              <h2 id="bulk-title" className="bulk-hero__title">Quality Andhra Flavours. Better Together in Bulk.</h2>
              <p className="bulk-hero__lead">
                From restaurants and retailers to corporate gifting and special events, explore authentic Swahasree Foods products with flexible quantities, personalised quotations, and dependable order support.
              </p>
              <div className="bulk-hero__actions">
                <a href="#bulk-enquiry" className="bulk-hero__cta">Request a Bulk Quote <ArrowIcon size={17} /></a>
                {WHATSAPP_URL && (
                  <a href={WHATSAPP_URL} target="_blank" rel="noreferrer" className="bulk-hero__alt">
                    <WhatsAppIcon size={18} /> Chat on WhatsApp
                  </a>
                )}
              </div>
            </div>

            <figure className="bulk-hero__showcase">
              <div className="bulk-hero__photos">
                <img className="bulk-hero__feature" src="/brand/avakaya-mango.webp" alt="Andhra mango avakaya pickle in a glass jar" width={720} height={720} loading="lazy" decoding="async" />
                <img className="bulk-hero__podi" src="/brand/pantry-podis.webp" alt="Andhra podi spice powder" width={550} height={550} loading="lazy" decoding="async" />
                <img src="/brand/pantry-sweets.webp" alt="Traditional dry fruit laddus" width={550} height={458} loading="lazy" decoding="async" />
                <img src="/brand/pantry-snacks.webp" alt="Crisp savoury ribbon pakodi" width={550} height={550} loading="lazy" decoding="async" />
              </div>
              <figcaption>Bulk packs and gift assortments by enquiry</figcaption>
            </figure>
          </div>
        </div>
      </section>

      <section className="container bulk-steps" aria-labelledby="bulk-steps-title">
        <h2 id="bulk-steps-title" className="bulk__heading">How bulk ordering works</h2>
        <ol className="bulk-steps__list" role="list">
          {STEPS.map(({ icon, title, text }) => (
            <li key={title}>
              <span className="bulk-steps__icon">{icon}</span>
              <div>
                <h3>{title}</h3>
                <p>{text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="container bulk-benefits" aria-labelledby="bulk-benefits-title">
        <h2 id="bulk-benefits-title" className="bulk__heading">Why businesses choose us</h2>
        <ul className="bulk-benefits__list" role="list">
          {BENEFITS.map(({ icon, title, text }) => (
            <li key={title}>
              {icon}
              <h3>{title}</h3>
              <p>{text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="container bulk-contact" aria-labelledby="bulk-contact-title">
        <div className="bulk-contact__panel">
          <div className="bulk-contact__intro">
            <h2 id="bulk-contact-title">Talk to our bulk orders team</h2>
            <p>Ask about pack sizes, corporate gifting or delivery.</p>
          </div>
          <ul className="bulk-contact__links" role="list">
            {WHATSAPP_URL && (
              <li>
                <a href={WHATSAPP_URL} target="_blank" rel="noreferrer" className="bulk-contact__link">
                  <WhatsAppIcon size={20} /> <span><strong>WhatsApp</strong>{WHATSAPP_DISPLAY}</span>
                </a>
              </li>
            )}
            <li>
              <a href={`mailto:${SUPPORT_EMAIL}`} className="bulk-contact__link">
                <MailIcon size={20} /> <span><strong>Email</strong>{SUPPORT_EMAIL}</span>
              </a>
            </li>
            {SUPPORT_PHONE && (
              <li>
                <a href={`tel:${SUPPORT_PHONE}`} className="bulk-contact__link">
                  <PhoneIcon size={20} /> <span><strong>Phone</strong>{SUPPORT_PHONE_DISPLAY}</span>
                </a>
              </li>
            )}
          </ul>
        </div>
      </section>
    </div>
  )
}
