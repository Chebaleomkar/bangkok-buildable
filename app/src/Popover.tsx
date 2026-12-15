import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { clampShift } from './popoverPosition'

type Props = {
  /** The trigger's content, and its accessible name when the content is an icon. */
  label: ReactNode
  ariaLabel?: string
  title?: string
  className?: string
  /** Which way the card opens from the trigger. */
  align?: 'start' | 'end'
  /** Open on first render (a road side still missing its width). */
  defaultOpen?: boolean
  /** The trigger button, for a caller that moves focus to it. */
  buttonRef?: React.RefObject<HTMLButtonElement | null>
  children: (close: () => void) => ReactNode
}

/**
 * A small card under a button: opens on click, closes on Escape, a click outside, or `close()` from its
 * content. Focus moves into the card on opening and back to the button on Escape.
 */
export function Popover({ label, ariaLabel, title, className, align = 'start', defaultOpen = false, buttonRef, children }: Props) {
  const [open, setOpen] = useState(defaultOpen)
  const id = useId()
  const box = useRef<HTMLSpanElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const card = useRef<HTMLSpanElement>(null)
  // Shift the open card sideways so it stays inside the panel (or the window): it is clipped otherwise. Set on
  // the element after every render while open (the line it hangs from can still be laying out).
  const shift = useRef(0)
  useLayoutEffect(() => {
    const el = card.current
    if (!open || !el) {
      shift.current = 0
      return
    }
    const r = el.getBoundingClientRect()
    const panel = el.closest('.panel-body, .panel')?.getBoundingClientRect()
    const next = clampShift({ left: r.left - shift.current, right: r.right - shift.current }, panel ?? { left: 0, right: window.innerWidth })
    if (Math.abs(next - shift.current) > 0.5) {
      shift.current = next
      el.style.transform = next ? `translateX(${next}px)` : ''
    }
  })
  useEffect(() => {
    if (!open) return
    // Closes on a click or on focus anywhere else (opening "?" closes the menu), and on Escape from anywhere.
    const outside = (e: Event) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false)
    }
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setOpen(false)
      if (box.current?.contains(document.activeElement)) button.current?.focus()
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])
  return (
    <span className="popover" ref={box}>
      <button
        ref={(el) => {
          button.current = el
          if (buttonRef) buttonRef.current = el
        }}
        type="button"
        className={className}
        aria-label={ariaLabel}
        title={title}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => {
          setOpen(!open)
          if (!open) requestAnimationFrame(() => document.getElementById(id)?.querySelector<HTMLElement>('button, input, [tabindex]')?.focus())
        }}
      >
        {label}
      </button>
      {open && (
        <span
          ref={card}
          id={id}
          className={`popover-card align-${align}`}
          onKeyDown={(e) => {
            if (e.key !== 'Escape') return
            e.stopPropagation()
            setOpen(false)
            button.current?.focus()
          }}
        >
          {children(() => setOpen(false))}
        </span>
      )}
    </span>
  )
}
