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
  // − and + step from the current value (or the bottom of the range), clamped to it, at the field's precision.
  const decimals = (String(step).split('.')[1] ?? '').length
  const nudge = (dir: 1 | -1) => {
    const now = parse(text) ?? (dir > 0 ? min - step : max + step)
    const next = Math.min(max, Math.max(min, Number((now + dir * step).toFixed(decimals))))
    setText(String(next))
    onCommit(next)
  }
  return (
    <span className="field">
      <span className={invalid ? 'stepper is-invalid' : 'stepper'}>
        <button type="button" className="stepper-btn" aria-label={`Less: ${label}`} onClick={() => nudge(-1)} disabled={parse(text) !== null && parse(text)! <= min}>
          <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M3.5 8h9" /></svg>
        </button>
        {/* Text with a decimal keyboard, not type=number: no browser spinner arrows, and typing stays free. */}
        <input
          type="text"
          inputMode="decimal"
          name={label}
          autoComplete="off"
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
          onKeyDown={(e) => {
            if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
              e.preventDefault()
              nudge(e.key === 'ArrowUp' ? 1 : -1)
            }
          }}
        />
        <span className="stepper-unit" aria-hidden="true">m</span>
        <button type="button" className="stepper-btn" aria-label={`More: ${label}`} onClick={() => nudge(1)} disabled={parse(text) !== null && parse(text)! >= max}>
          <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M3.5 8h9M8 3.5v9" /></svg>
        </button>
      </span>
      <small className={invalid ? 'field-range is-invalid' : 'field-range'} role={invalid ? 'alert' : undefined}>
        {invalid || text.trim() === '' ? `Enter ${range}` : range}
      </small>
    </span>
  )
}
