import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'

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
  // Shift the open card sideways so it stays inside the panel (or the window): it is clipped otherwise.
  const [shift, setShift] = useState(0)
  useLayoutEffect(() => {
    if (!open || !card.current) return
    const r = card.current.getBoundingClientRect()
    const panel = card.current.closest('.panel')?.getBoundingClientRect()
    const bounds = panel ?? { left: 0, right: window.innerWidth }
    const margin = 8
    const left = r.left - shift
    const right = r.right - shift
    const next = right > bounds.right - margin ? Math.max(bounds.left + margin - left, bounds.right - margin - right) : left < bounds.left + margin ? bounds.left + margin - left : 0
    // eslint-disable-next-line react-hooks/set-state-in-effect -- a measurement, applied before paint
    setShift(next)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- measured once per opening
  }, [open])
  useEffect(() => {
    if (!open) return
    const outside = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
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
          style={shift ? { transform: `translateX(${shift}px)` } : undefined}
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
