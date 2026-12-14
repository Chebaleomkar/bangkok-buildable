import { useState } from 'react'

type Props = {
  value: number | null
  min: number
  max: number
  step: number
  label: string
  placeholder?: string
  /** Called with a number inside [min, max], or null when the field is emptied. */
  onCommit(value: number | null): void
}

/** Keeps the typed text while it is incomplete ("2", "12.") and commits only valid numbers. */
export function NumberField({ value, min, max, step, label, placeholder, onCommit }: Props) {
  const [text, setText] = useState(value === null ? '' : String(value))
  const [seen, setSeen] = useState(value)
  if (value !== seen) {
    setSeen(value)
    if (text === '' || Number(text) !== value) setText(value === null ? '' : String(value))
  }
  return (
    <span className="field">
      <input
        type="number"
        inputMode="decimal"
        min={min}
        max={max}
        step={step}
        placeholder={placeholder}
        aria-label={label}
        value={text}
        onChange={(e) => {
          const t = e.currentTarget.value
          setText(t)
          const v = Number(t)
          if (t === '') onCommit(null)
          else if (Number.isFinite(v) && v >= min && v <= max) onCommit(v)
        }}
      />
      <small>m</small>
    </span>
  )
}
