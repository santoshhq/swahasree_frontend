import { useEffect, useId, useState, type FormEvent } from 'react'
import { checkDelivery } from '../lib/api'
import { TruckIcon } from './Icons'

// The last PIN checked, so the next product page shows its answer straight away.
const SAVED_PIN = 'swahasree:delivery-pin'
const PIN = /^[1-9]\d{5}$/

function savedPin() {
  try { return localStorage.getItem(SAVED_PIN) ?? '' } catch { return '' }
}

type Result = { pin: string; available: boolean } | { pin: string; error: string }

/**
 * "Check delivery" on the product page: the customer types their PIN code and sees whether we
 * deliver there (Shiprocket). Only yes or no: no delivery charge or date.
 */
export function DeliveryCheck() {
  const id = useId()
  const [pin, setPin] = useState(savedPin)
  const [checking, setChecking] = useState<string | null>(() => (PIN.test(savedPin()) ? savedPin() : null))
  const [result, setResult] = useState<Result | null>(null)
  const [inputError, setInputError] = useState<string | null>(null)

  useEffect(() => {
    if (!checking) return
    const controller = new AbortController()
    checkDelivery(checking, controller.signal)
      .then((r) => {
        setResult({ pin: checking, available: r.available })
        try { localStorage.setItem(SAVED_PIN, checking) } catch { /* private mode: just not remembered */ }
      })
      .catch((err: Error) => { if (!controller.signal.aborted) setResult({ pin: checking, error: err.message }) })
      .finally(() => { if (!controller.signal.aborted) setChecking(null) })
    return () => controller.abort()
  }, [checking])

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!PIN.test(pin)) {
      setInputError('Enter a 6-digit PIN code')
      return
    }
    setInputError(null)
    setResult(null)
    setChecking(pin)
  }

  const shown = result && result.pin === pin ? result : null

  return (
    <form className="pin-check" onSubmit={submit} noValidate>
      <label htmlFor={id} className="pin-check__label"><TruckIcon size={18} /> Check delivery</label>
      <div className="pin-check__row">
        <input
          id={id}
          className="pin-check__input"
          inputMode="numeric"
          autoComplete="postal-code"
          placeholder="Enter PIN code"
          maxLength={6}
          value={pin}
          onChange={(e) => { setPin(e.target.value.replace(/\D/g, '').slice(0, 6)); setInputError(null) }}
          aria-invalid={inputError ? true : undefined}
          aria-describedby={`${id}-result`}
        />
        <button type="submit" className="pin-check__button" disabled={!!checking}>
          {checking ? 'Checking…' : 'Check'}
        </button>
      </div>
      <p id={`${id}-result`} className="pin-check__result" aria-live="polite">
        {inputError ? <span className="pin-check__msg is-error">{inputError}</span>
          : !shown ? null
          : 'error' in shown ? <span className="pin-check__msg is-error">{shown.error}</span>
          : shown.available ? <span className="pin-check__msg is-yes"><TruckIcon size={18} /> Delivery available to {shown.pin}</span>
          : <span className="pin-check__msg is-no">Sorry, we don't deliver to {shown.pin} yet</span>}
      </p>
    </form>
  )
}
