import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { ApiError, completeProfile, sendLoginCode, verifyLoginCode, type CustomerSignInResult, type LoginCodeSent } from '../lib/api'
import { ArrowIcon, BellIcon, MailIcon, PhoneIcon, ShieldIcon, UserIcon } from './Icons'
import { PasteCodeButton } from './PasteCodeButton'

// The same rules as the backend (models/customer_model.py), so most mistakes show before a request:
// a 10-digit Indian mobile number (no +91, no spaces) or an email address. The backend still checks.
const MOBILE = /^[6-9][0-9]{9}$/
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const CODE_LENGTH = 6

type Checked = { value: string; kind: 'email' | 'sms' } | { error: string }

function checkIdentifier(raw: string): Checked {
  const value = raw.trim()
  if (!value) return { error: 'Enter your mobile number or email.' }
  if (value.includes('@')) {
    return EMAIL.test(value) ? { value: value.toLowerCase(), kind: 'email' } : { error: 'Enter a valid email address.' }
  }
  if (MOBILE.test(value)) return { value, kind: 'sms' }
  if (/^[+\d\s-]+$/.test(value)) return { error: 'Enter a valid 10-digit mobile number, without +91 or spaces.' }
  return { error: 'Enter a valid email address or 10-digit mobile number.' }
}

/**
 * While typing: once the field looks like a phone number (digits, spaces, +, - or brackets only),
 * keep just the digits and stop at 10. A pasted "+91 98765 43210" or "098765 43210" loses its
 * +91 / 0 prefix first. Anything with a letter or @ is an email and is left as typed.
 */
function shapeIdentifier(raw: string): string {
  if (!/^[\d\s+\-()]*$/.test(raw)) return raw
  let digits = raw.replace(/\D/g, '')
  // Only a full number with its prefix (12 digits from 91, 11 from 0): typing an 11th digit onto
  // a number that happens to start with 91 must not strip it.
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2)
  else if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1)
  return digits.slice(0, 10)
}

/**
 * Sign in with a one-time code: the shopper types a mobile number or an email, "Continue" sends a
 * 6-digit code by SMS or email, and typing it signs them in. A first sign-in creates the account;
 * an email or number another account gave on its profile opens that same account.
 *
 * A new account must then give its name, plus an email (mobile sign-in) or a mobile number (email
 * sign-in). Each email and number belongs to one account only: one already in use is refused, and
 * the shopper can sign in with it instead. onSignedIn runs only after that, so closing the popup
 * halfway leaves them signed out and they're asked again next time.
 */
export function CodeSignIn({ initialIdentifier, onSignedIn, onStepChange }: {
  initialIdentifier?: string | null
  onSignedIn: (result: CustomerSignInResult) => void
  // Which screen is showing: typing the number or email, entering the code, or the profile step.
  onStepChange?: (step: 'identifier' | 'code' | 'profile') => void
}) {
  const [identifier, setIdentifier] = useState(shapeIdentifier(initialIdentifier ?? ''))
  const [sent, setSent] = useState<(LoginCodeSent & { identifier: string }) | null>(null)
  // Signed in, but the account still needs its name and other contact detail.
  const [pending, setPending] = useState<CustomerSignInResult | null>(null)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState<'sending' | 'verifying' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [resendIn, setResendIn] = useState(0)
  // Seconds left before the code expires (5 minutes from when it was sent).
  const [expiresIn, setExpiresIn] = useState(0)
  const codeInput = useRef<HTMLInputElement>(null)
  // For the boxes: which one shows as active while the (invisible) code field has focus.
  const [codeFocused, setCodeFocused] = useState(false)
  const identifierInput = useRef<HTMLInputElement>(null)
  const fieldId = useId()
  const errorId = useId()

  // "Resend code in 42s", counting down once a second.
  useEffect(() => {
    if (resendIn <= 0) return
    const timer = window.setTimeout(() => setResendIn((s) => s - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [resendIn])

  useEffect(() => {
    if (expiresIn <= 0) return
    const timer = window.setTimeout(() => setExpiresIn((s) => s - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [expiresIn])

  useEffect(() => {
    if (sent) codeInput.current?.focus()
  }, [sent])

  const step = pending ? 'profile' : sent ? 'code' : 'identifier'
  useEffect(() => {
    onStepChange?.(step)
  }, [step, onStepChange])

  const send = async (value: string) => {
    setBusy('sending')
    setError(null)
    try {
      const result = await sendLoginCode(value)
      setSent({ ...result, identifier: value })
      setCode('')
      setResendIn(result.resend_after_seconds)
      setExpiresIn(result.expires_in_seconds)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(null)
    }
  }

  const submitIdentifier = (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    const checked = checkIdentifier(identifier)
    if ('error' in checked) {
      setError(checked.error)
      identifierInput.current?.focus()
      return
    }
    void send(checked.value)
  }

  const verify = async (otp: string) => {
    if (!sent || busy || otp.length !== CODE_LENGTH) return
    setBusy('verifying')
    setError(null)
    try {
      const result = await verifyLoginCode(sent.identifier, otp, sent.challenge_id)
      if (result.customer.needs_profile) {
        setPending(result)
        setBusy(null)
        return
      }
      onSignedIn(result)
    } catch (err) {
      setError((err as Error).message)
      setCode('')
      codeInput.current?.focus()
      setBusy(null)
    }
  }

  const typeCode = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, CODE_LENGTH)
    setCode(digits)
    // The last digit typed (or an SMS autofill) signs in straight away.
    if (digits.length === CODE_LENGTH) void verify(digits)
  }

  const changeIdentifier = () => {
    setSent(null)
    setCode('')
    setError(null)
    window.setTimeout(() => identifierInput.current?.focus())
  }

  const errorText = error && <p id={errorId} className="code-signin__error" role="alert">{error}</p>

  // The profile step's email or number belongs to another account: sign in with it instead.
  const signInWith = (value: string) => {
    setPending(null)
    setIdentifier(value)
    void send(value)
  }

  if (pending) {
    return <CompleteProfile result={pending} onDone={onSignedIn} onSignInWith={signInWith} />
  }

  if (!sent) {
    return (
      <form className="code-signin" onSubmit={submitIdentifier} noValidate>
        <div className={`field code-signin__field${error ? ' field--error' : ''}`}>
          <label htmlFor={fieldId}>Mobile number or email</label>
          <span className="code-signin__input">
            <span className="code-signin__input-icon" aria-hidden>
              {identifier.includes('@') ? <MailIcon size={18} /> : /^\s*[+\d]/.test(identifier) ? <PhoneIcon size={18} /> : <UserIcon size={18} />}
            </span>
            <input
              ref={identifierInput}
              id={fieldId}
              type="text"
              name="username"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              placeholder="Enter mobile number or email"
              value={identifier}
              onChange={(e) => { setIdentifier(shapeIdentifier(e.target.value)); setError(null) }}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? errorId : undefined}
              maxLength={254}
              disabled={busy !== null}
            />
          </span>
        </div>
        {errorText}
        <ul className="code-signin__notice">
          <li>
            <ShieldIcon size={19} />
            <span><strong>Secure, password-free sign in</strong>We'll send you an OTP code.</span>
          </li>
          <li>
            <BellIcon size={19} />
            <span><strong>Stay updated on your orders</strong>Receive order and delivery updates.</span>
          </li>
        </ul>
        <button type="submit" className="code-signin__submit" disabled={busy !== null} aria-busy={busy !== null || undefined}>
          {busy === 'sending' ? 'Sending OTP code…' : <>Continue <ArrowIcon size={18} /></>}
        </button>
      </form>
    )
  }

  const byEmail = sent.login_type === 'email'
  return (
    <form className="code-signin" onSubmit={(e) => { e.preventDefault(); void verify(code) }} noValidate>
      <p className="code-signin__sent" role="status">
        Enter the 6-digit OTP code we {byEmail ? 'emailed' : 'texted'} to <strong>{sent.masked_identifier}</strong>
        <button type="button" className="text-button code-signin__change" onClick={changeIdentifier}>Change</button>
      </p>
      <div className={`field code-signin__field${error ? ' field--error' : ''}`}>
        <label htmlFor={fieldId} className="visually-hidden">6-digit OTP code</label>
        {/* Six boxes drawn over one real input: SMS autofill, paste and the number keyboard all
            work as with a normal field, and screen readers hear a single "6-digit code" field. */}
        <div className={`otp-boxes${busy === 'verifying' ? ' otp-boxes--busy' : ''}`}>
          <input
            ref={codeInput}
            id={fieldId}
            className="otp-boxes__input"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]*"
            maxLength={CODE_LENGTH}
            value={code}
            onChange={(e) => { typeCode(e.target.value); if (error) setError(null) }}
            onFocus={(e) => { setCodeFocused(true); const end = e.target.value.length; e.target.setSelectionRange(end, end) }}
            onBlur={() => setCodeFocused(false)}
            disabled={busy === 'verifying'}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
          />
          {Array.from({ length: CODE_LENGTH }, (_, i) => {
            const active = codeFocused && i === Math.min(code.length, CODE_LENGTH - 1)
            return (
              <span key={i} aria-hidden
                className={`otp-boxes__box${code[i] ? ' is-filled' : ''}${active ? ' is-active' : ''}${active && !code[i] ? ' is-caret' : ''}`}>
                {code[i] ?? ''}
              </span>
            )
          })}
        </div>
      </div>
      {errorText}
      {/* No countdown while the code is good; only a note once it has run out. */}
      {expiresIn <= 0 && (
        <p className="code-signin__expiry code-signin__expiry--over">This OTP code has expired. Request a new one below.</p>
      )}
      {byEmail && <PasteCodeButton length={CODE_LENGTH} onPaste={typeCode} />}
      <button type="submit" className="code-signin__submit" disabled={busy !== null || code.length !== CODE_LENGTH}
        aria-busy={busy === 'verifying' || undefined}>
        {busy === 'verifying' ? 'Signing you in…' : 'Verify and continue'}
      </button>
      <p className="code-signin__resend">
        {resendIn > 0 ? (
          <>Didn't get it? Resend in {resendIn}s</>
        ) : (
          <button type="button" className="text-button" disabled={busy !== null} onClick={() => void send(sent.identifier)}>
            {busy === 'sending' ? 'Sending…' : 'Resend OTP code'}
          </button>
        )}
      </p>
    </form>
  )
}

// After the first code sign-in: name, plus whichever contact detail the sign-in didn't give.
function CompleteProfile({ result, onDone, onSignInWith }: {
  result: CustomerSignInResult
  onDone: (result: CustomerSignInResult) => void
  onSignInWith: (identifier: string) => void
}) {
  const { customer } = result
  const askEmail = !customer.email
  // As the backend: a number not verified by an SMS sign-in is asked for (prefilled from checkout).
  const askMobile = !customer.phone_number
  const [name, setName] = useState(customer.name ?? '')
  const [email, setEmail] = useState('')
  const [mobile, setMobile] = useState(customer.mobile_number ?? '')
  const [errors, setErrors] = useState<{ name?: string; email?: string; mobile?: string; form?: string }>({})
  // The email or number the backend said already belongs to another account (409).
  const [taken, setTaken] = useState<{ kind: 'email' | 'mobile'; value: string } | null>(null)
  const [saving, setSaving] = useState(false)
  const nameId = useId()
  const emailId = useId()
  const mobileId = useId()
  const firstInput = useRef<HTMLInputElement>(null)

  useEffect(() => { firstInput.current?.focus() }, [])

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (saving) return
    const next: typeof errors = {}
    const cleanName = name.trim().replace(/\s+/g, ' ')
    if (cleanName.length < 2) next.name = 'Enter your name.'
    if (askEmail && !EMAIL.test(email.trim())) next.email = 'Enter a valid email address.'
    if (askMobile && !MOBILE.test(mobile.trim())) next.mobile = 'Enter a valid 10-digit mobile number, without +91 or spaces.'
    setErrors(next)
    setTaken(null)
    if (Object.keys(next).length) return
    setSaving(true)
    const cleanEmail = email.trim().toLowerCase()
    const cleanMobile = mobile.trim()
    try {
      const updated = await completeProfile(result.access_token, {
        name: cleanName,
        ...(askEmail ? { email: cleanEmail } : {}),
        ...(askMobile ? { mobile_number: cleanMobile } : {}),
      })
      onDone({ ...result, customer: updated })
    } catch (err) {
      const message = (err as Error).message
      if (err instanceof ApiError && err.status === 409) {
        // The backend checks the email before the number, and its message says which one.
        const kind = askEmail && /email/i.test(message) ? 'email' : 'mobile'
        setTaken({ kind, value: kind === 'email' ? cleanEmail : cleanMobile })
        setErrors({ [kind]: message })
      } else {
        setErrors({ form: message })
      }
      setSaving(false)
    }
  }

  // Under the field: the message, and a way to sign in to the account that has it.
  const takenAction = (kind: 'email' | 'mobile') =>
    taken?.kind === kind && (
      <button type="button" className="text-button code-signin__switch" onClick={() => onSignInWith(taken.value)}>
        Sign in with {taken.value} instead
      </button>
    )

  return (
    <form className="code-signin" onSubmit={submit} noValidate>
      <p className="code-signin__sent" role="status">
        <strong>Almost done!</strong> Tell us a little about you to finish creating your account.
      </p>
      <div className={`field code-signin__field${errors.name ? ' field--error' : ''}`}>
        <label htmlFor={nameId}>Full name</label>
        <input ref={firstInput} id={nameId} type="text" autoComplete="name" value={name} maxLength={100}
          onChange={(e) => setName(e.target.value)} aria-invalid={errors.name ? true : undefined} required />
        {errors.name && <p className="field__error" role="alert">{errors.name}</p>}
      </div>
      {askEmail && (
        <div className={`field code-signin__field${errors.email ? ' field--error' : ''}`}>
          <label htmlFor={emailId}>Email</label>
          <input id={emailId} type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false}
            placeholder="you@example.com" value={email} maxLength={254}
            onChange={(e) => { setEmail(e.target.value); if (taken?.kind === 'email') { setTaken(null); setErrors((x) => ({ ...x, email: undefined })) } }}
            aria-invalid={errors.email ? true : undefined} required />
          {errors.email && <p className="field__error" role="alert">{errors.email}</p>}
          {takenAction('email')}
          <small className="code-signin__hint">Your order confirmations go here.</small>
        </div>
      )}
      {askMobile && (
        <div className={`field code-signin__field${errors.mobile ? ' field--error' : ''}`}>
          <label htmlFor={mobileId}>Mobile number</label>
          <input id={mobileId} type="tel" inputMode="numeric" autoComplete="tel-national" placeholder="98765 43210"
            value={mobile} maxLength={10}
            onChange={(e) => { setMobile(e.target.value.replace(/\D/g, '').slice(0, 10)); if (taken?.kind === 'mobile') { setTaken(null); setErrors((x) => ({ ...x, mobile: undefined })) } }}
            aria-invalid={errors.mobile ? true : undefined} required />
          {errors.mobile && <p className="field__error" role="alert">{errors.mobile}</p>}
          {takenAction('mobile')}
          <small className="code-signin__hint">For delivery updates. 10 digits, without +91.</small>
        </div>
      )}
      {errors.form && <p className="code-signin__error" role="alert">{errors.form}</p>}
      <button type="submit" className="code-signin__submit" disabled={saving} aria-busy={saving || undefined}>
        {saving ? 'Saving…' : 'Save and continue'}
      </button>
    </form>
  )
}
