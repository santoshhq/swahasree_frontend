import { SlidersHorizontal, X } from 'lucide-react'
import { useEffect, useId, useRef } from 'react'
import { useConfetti } from './Confetti'
import { CheckIcon } from './Icons'
import { enabledFlavors, FLAVOR_LABELS, FLAVOR_LEVELS, flavorMinimumGrams, flavorSummary } from '../lib/flavor'
import { weightLabel } from '../lib/format'
import type { FlavorField, FlavorLevel, FlavorSelection, ProductCustomization } from '../lib/types'

export function FlavorLevelOptions({ field, value, onChange }: {
  field: FlavorField
  value?: FlavorLevel
  onChange: (level: FlavorLevel) => void
}) {
  const name = useId()

  return (
    <fieldset className="flavor-options">
      <legend>{FLAVOR_LABELS[field]} level</legend>
      <div className="flavor-options__choices">
        {FLAVOR_LEVELS.map((level) => (
          <label key={level}>
            <input type="radio" name={name} value={level} checked={level === value} onChange={() => onChange(level)} />
            {level}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

// Cart and checkout show this tag; "Edit" beside it opens FlavorEditor under the item.
export function CustomizedTag({ selection }: { selection?: FlavorSelection }) {
  const summary = flavorSummary(selection)
  return <span className="tag tag--custom" title={summary} aria-label={summary ? `Customized: ${summary}` : 'Customized'}>Customized</span>
}

// The tag plus the Edit / Done toggle for a cart or checkout line.
export function CustomizedControls({ selection, open, editorId, onToggle }: {
  selection?: FlavorSelection
  open: boolean
  editorId: string
  onToggle: () => void
}) {
  return (
    <span className="customized-controls">
      <CustomizedTag selection={selection} />
      <button type="button" className="text-button" aria-expanded={open} aria-controls={editorId} onClick={onToggle}>
        {open ? 'Done' : 'Edit'}
      </button>
    </span>
  )
}

const hasLevels = (selection?: FlavorSelection) => Boolean(selection && Object.values(selection).some(Boolean))

// A level picked by mistake can't be un-ticked (they're radio buttons), so this clears them all and
// the product goes back to the standard recipe. Shown only once something is picked.
function ClearFlavors({ selection, onClear }: { selection?: FlavorSelection; onClear?: () => void }) {
  if (!onClear || !hasLevels(selection)) return null
  return (
    <button type="button" className="flavor-clear" onClick={onClear}>
      <X size={15} strokeWidth={2.5} aria-hidden /> Remove customization
    </button>
  )
}

// The level choices opened under a cart or checkout line. Changes apply to the cart straight away.
export function FlavorEditor({ id, settings, selection, onChange, onClear }: {
  id: string
  settings?: ProductCustomization
  selection?: FlavorSelection
  onChange: (field: FlavorField, level: FlavorLevel) => void
  onClear?: () => void
}) {
  const fields = enabledFlavors(settings)
  if (!fields.length) return null
  return (
    <div id={id} className="flavor-editor">
      {fields.map((field) => (
        <FlavorLevelOptions key={field} field={field} value={selection?.[field]} onChange={(level) => onChange(field, level)} />
      ))}
      <ClearFlavors selection={selection} onClear={onClear} />
    </div>
  )
}

// "spice", "spice and oil", "spice, oil and salt".
function listOf(words: string[]) {
  return words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`
}

export function FlavorPanel({ name, grams, settings, selection, onChange, onClear, preview = false }: {
  name: string
  grams: number
  settings?: ProductCustomization
  selection?: FlavorSelection
  onChange: (field: FlavorField, level: FlavorLevel) => void
  onClear?: () => void
  preview?: boolean
}) {
  const titleId = useId()
  const min = flavorMinimumGrams(settings)
  const fields = enabledFlavors(settings)
  const remaining = min - grams
  const unlocked = Boolean(min && fields.length && remaining <= 0)
  const celebrated = useRef(unlocked && !preview)
  const panel = useRef<HTMLElement>(null)
  const { fire, confetti } = useConfetti()

  useEffect(() => {
    if (!unlocked || celebrated.current) return
    const frame = window.requestAnimationFrame(() => {
      celebrated.current = true
      fire(panel.current)
    })
    return () => window.cancelAnimationFrame(frame)
  }, [unlocked, fire])

  if (!min || !fields.length) return null
  // "spice, oil and salt": only the levels this product lets the customer choose.
  const levels = listOf(fields.map((field) => FLAVOR_LABELS[field].toLowerCase()))
  if (remaining > 0) {
    const percent = Math.min(100, Math.max(0, Math.round((grams / min) * 100)))
    return (
      <section className="flavor-unlock" aria-labelledby={titleId}>
        <span className="flavor-unlock__icon"><SlidersHorizontal size={22} strokeWidth={2.25} aria-hidden /></span>
        <div className="flavor-unlock__heading">
          <p className="flavor-unlock__eyebrow">Made your way</p>
          <h2 id={titleId}>Choose your own {levels} levels</h2>
        </div>
        <div className="flavor-unlock__body">
          <p role="status">Add <strong key={remaining} className="flavor-unlock__remaining">{weightLabel(remaining)} more</strong> of {name} to customize it to your taste.</p>
          <div className="flavor-unlock__progress" role="progressbar" aria-label={`Towards customizing ${name}`}
            aria-valuemin={0} aria-valuemax={min} aria-valuenow={Math.min(grams, min)}
            aria-valuetext={`${weightLabel(grams)} of ${weightLabel(min)}`}>
            <span style={{ width: `${percent}%` }}><i className="flavor-unlock__tip" /></span>
          </div>
          <p className="flavor-unlock__scale" aria-hidden>
            <span key={grams} className="flavor-unlock__selected">{weightLabel(grams)} selected</span>
            <span>{weightLabel(min)} unlocks it</span>
          </p>
        </div>
      </section>
    )
  }

  return (
    <section className="flavor-panel" aria-labelledby={titleId} ref={panel}>
      {confetti}
      <div className="flavor-panel__head">
        <span className="flavor-panel__icon"><CheckIcon /></span>
        <div>
          <h2 id={titleId}>Customize {name}</h2>
          <p role="status">{preview ? `Customization unlocked! Pick your ${levels} levels, then add these packs to your cart.`
            : `Customization unlocked. Pick the ${levels} levels you’d like for your order.`}</p>
        </div>
      </div>
      <div className="flavor-panel__fields">
        {fields.map((field) => (
          <FlavorLevelOptions key={field} field={field} value={selection?.[field]}
            onChange={(level) => onChange(field, level)} />
        ))}
      </div>
      <ClearFlavors selection={selection} onClear={onClear} />
    </section>
  )
}
