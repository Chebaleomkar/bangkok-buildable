import { useState } from 'react'

type Props = {
  value: number | null
  min: number
  max: number
  step: number
  label: string
  placeholder?: string
  /** Called with a number inside [min, max], or null for anything else (blank, 0 below min, over max), so results never use a value the field doesn't show. */
  onCommit(value: number | null): void
}

/** Keeps the typed text as typed ("12.", "0", "201") and commits its number only when inside [min, max]. */
export function NumberField({ value, min, max, step, label, placeholder, onCommit }: Props) {
  const parse = (t: string) => {
    const v = Number(t)
    return t.trim() !== '' && Number.isFinite(v) && v >= min && v <= max ? v : null
  }
  const [text, setText] = useState(value === null ? '' : String(value))
  const [seen, setSeen] = useState(value)
  if (value !== seen) {
    setSeen(value)
    // Overwrite only when the value came from elsewhere; invalid text that committed null stays visible.
    if (parse(text) !== value) setText(value === null ? '' : String(value))
  }
  const invalid = text.trim() !== '' && parse(text) === null
  const range = `${min}–${max} m`
  return (
    <span className="field">
      <input
        type="number"
        inputMode="decimal"
        min={min}
        max={max}
        step={step}
        placeholder={placeholder}
        aria-label={`${label}, ${range}`}
        aria-invalid={invalid || undefined}
        title={`Between ${min} and ${max} m`}
        value={text}
        onChange={(e) => {
          const t = e.currentTarget.value
          setText(t)
          onCommit(parse(t))
        }}
      />
      <small>m</small>
      <small className={invalid ? 'field-range is-invalid' : 'field-range'} role={invalid ? 'alert' : undefined}>
        {invalid || text.trim() === '' ? `Enter ${range}` : range}
      </small>
    </span>
  )
}
