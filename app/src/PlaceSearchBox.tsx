import { useId, useMemo, useState } from 'react'
import { KIND_WORDS, searchPlaces, type Place } from './placeSearch'

/**
 * "Search a place": a combobox over the offline gazetteer. Arrow keys move through the matches, Enter or a
 * click flies the map there, Escape clears.
 */
export function PlaceSearchBox({ onPlace }: { onPlace: (p: Place) => void }) {
  const [text, setText] = useState('')
  const [active, setActive] = useState(0)
  const [open, setOpen] = useState(false)
  const id = useId()
  const hits = useMemo(() => searchPlaces(text), [text])
  const shown = open && hits.length > 0
  const choose = (p: Place) => {
    onPlace(p)
    setText(p.name)
    setOpen(false)
  }
  return (
    <div className="place-search">
      <svg className="place-search-icon" viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="9" cy="9" r="5.5" /><path d="M13.2 13.2 17 17" /></svg>
      <input
        type="search"
        role="combobox"
        name="place"
        autoComplete="off"
        spellCheck={false}
        placeholder="Search a place, road or station…"
        aria-label="Search a place, road or station"
        aria-expanded={shown}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={shown ? `${id}-${active}` : undefined}
        value={text}
        onChange={(e) => {
          setText(e.target.value)
          setActive(0)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' && hits.length) {
            e.preventDefault()
            setOpen(true)
            setActive((a) => (a + 1) % hits.length)
          } else if (e.key === 'ArrowUp' && hits.length) {
            e.preventDefault()
            setActive((a) => (a - 1 + hits.length) % hits.length)
          } else if (e.key === 'Enter' && shown) {
            e.preventDefault()
            choose(hits[active])
          } else if (e.key === 'Escape') {
            setText('')
            setOpen(false)
          }
        }}
      />
      {open && hits.length === 0 && text.trim().length >= 2 && (
        <p className="place-results place-none" role="status">No places found</p>
      )}
      {shown && (
        <ul id={`${id}-list`} role="listbox" className="place-results">
          {hits.map((p, i) => (
            <li
              key={`${p.name}-${p.kind}-${i}`}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === active}
              // Pointer down, not click: the input's blur would close the list before a click lands.
              onPointerDown={(e) => {
                e.preventDefault()
                choose(p)
              }}
              onPointerEnter={() => setActive(i)}
            >
              <span className="place-name">{p.name}</span>
              <span className="place-kind">{KIND_WORDS[p.kind] ?? p.kind}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
