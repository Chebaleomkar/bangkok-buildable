import { useCallback, useRef, type ReactNode } from 'react'
import { GlossaryContext, useGlossary } from './glossaryContext'
// The app's English-only copy of research/glossary.md (no Thai terms, sources in plain English).
import glossaryRaw from './content/glossary.md?raw'

/** Bold names and bare URLs, the only inline markup research/glossary.md uses. */
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|https?:\/\/[^\s)]+)/g).map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) return <strong key={i}>{part.slice(2, -2)}</strong>
    if (/^https?:\/\//.test(part)) {
      const url = part.replace(/[.,;]$/, '')
      return (
        <span key={i}>
          <a href={url} target="_blank" rel="noreferrer">{url.replace(/^https?:\/\//, '').slice(0, 48)}{url.length > 56 ? '…' : ''}</a>
          {part.slice(url.length)}
        </span>
      )
    }
    return part
  })
}

/** The term a paragraph defines: its leading bold text, lowercased, used to find it from an inline link. */
const termOf = (block: string) => /^\*\*([^*]+)\*\*/.exec(block)?.[1].toLowerCase() ?? null

type Block = { kind: 'h1' | 'h2' | 'hr' | 'p' | 'ul'; lines: string[] }

function parse(md: string): Block[] {
  const blocks: Block[] = []
  let cur: Block | null = null
  for (const raw of md.split(/\r?\n/)) {
    const line = raw.trimEnd()
    if (line === '') {
      cur = null
    } else if (line.startsWith('## ')) {
      blocks.push({ kind: 'h2', lines: [line.slice(3)] })
      cur = null
    } else if (line.startsWith('# ')) {
      blocks.push({ kind: 'h1', lines: [line.slice(2)] })
      cur = null
    } else if (line === '---') {
      blocks.push({ kind: 'hr', lines: [] })
      cur = null
    } else if (line.startsWith('- ')) {
      if (cur?.kind !== 'ul') blocks.push((cur = { kind: 'ul', lines: [] }))
      cur.lines.push(line.slice(2))
    } else {
      if (cur?.kind !== 'p') blocks.push((cur = { kind: 'p', lines: [] }))
      cur.lines.push(line)
    }
  }
  return blocks
}

/** Definitions first: the "Sources used below" paragraph and its list move to the end of the panel. */
function sourcesLast(blocks: Block[]): Block[] {
  const i = blocks.findIndex((b) => b.kind === 'p' && b.lines[0].startsWith('Sources used below'))
  if (i < 0) return blocks
  const n = blocks[i + 1]?.kind === 'ul' ? 2 : 1
  const moved = blocks.slice(i, i + n)
  const rest = [...blocks.slice(0, i), ...blocks.slice(i + n)]
  return [...rest, { kind: 'hr', lines: [] }, ...moved]
}

const BLOCKS = sourcesLast(parse(glossaryRaw))

/** Each entry's first sentence, for the hover card: "Floor area ratio, far" -> "total floor area … plot area." */
const SHORT = new Map(
  BLOCKS.flatMap((b) => {
    const term = b.kind === 'p' ? termOf(b.lines[0]) : null
    if (!term) return []
    const body = b.lines[0].replace(/^\*\*[^*]+\*\*:?\s*/, '')
    const first = /^.*?[.!?](\s|$)/.exec(body)?.[0].trim() ?? body
    return [[term, first.charAt(0).toUpperCase() + first.slice(1)] as const]
  }),
)
const shortFor = (term: string) => {
  const want = term.toLowerCase()
  for (const [k, v] of SHORT) if (k.includes(want)) return v
  return null
}

/** Hides the entries that don't match the search, in place: the static body never re-renders. */
function filterEntries(body: HTMLElement | null, query: string) {
  if (!body) return
  const q = query.trim().toLowerCase()
  body.querySelectorAll<HTMLElement>('p, ul, h3, hr').forEach((el) => {
    el.hidden = q !== '' && !(el.classList.contains('glossary-entry') && el.textContent!.toLowerCase().includes(q))
  })
}


export function GlossaryProvider({ children }: { children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)
  // Opens the dialog and highlights the entry directly: no state, so the static glossary body never re-renders.
  const open = useCallback((term: string | null) => {
    const d = dialog.current
    if (!d) return
    if (!d.open) d.showModal()
    const want = term?.toLowerCase()
    const hit = want ? [...d.querySelectorAll<HTMLElement>('[data-term]')].find((el) => el.dataset.term!.includes(want)) : null
    d.querySelectorAll('.is-target').forEach((el) => el.classList.remove('is-target'))
    if (hit) {
      hit.classList.add('is-target')
      hit.scrollIntoView({ block: 'start' })
    } else {
      d.querySelector('.glossary-body')?.scrollTo({ top: 0 })
    }
  }, [])

  return (
    <GlossaryContext.Provider value={open}>
      {children}
      <dialog
        ref={dialog}
        className="glossary"
        aria-labelledby="glossary-title"
        // Escape closes it even when focus is in the search box (some browsers leave that to the page).
        onKeyDown={(e) => e.key === 'Escape' && dialog.current?.close()}
      >
        <div className="glossary-bar">
          <h2 id="glossary-title">{BLOCKS.find((b) => b.kind === 'h1')?.lines[0] ?? 'Glossary'}</h2>
          <button type="button" className="ghost icon-button" aria-label="Close" title="Close" onClick={() => dialog.current?.close()}>
            <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M4 4l8 8M12 4l-8 8" /></svg>
          </button>
        </div>
        <div className="glossary-search">
          <input
            type="search"
            name="glossary-search"
            autoComplete="off"
            placeholder="Search a term…"
            aria-label="Search the terms"
            onChange={(e) => filterEntries(e.currentTarget.closest('dialog')?.querySelector('.glossary-body') as HTMLElement | null, e.currentTarget.value)}
          />
        </div>
        <div className="glossary-body">
          {BLOCKS.map((b, i) => {
            if (b.kind === 'h1') return null
            if (b.kind === 'h2') return <h3 key={i}>{b.lines[0]}</h3>
            if (b.kind === 'hr') return <hr key={i} />
            if (b.kind === 'ul') return <ul key={i}>{b.lines.map((l, j) => <li key={j}>{inline(l)}</li>)}</ul>
            const term = termOf(b.lines[0])
            return (
              <p key={i} data-term={term ?? undefined} className={term ? 'glossary-entry' : undefined}>
                {b.lines.map((l, j) => (
                  <span key={j} className={l.startsWith('Source:') ? 'glossary-source' : undefined}>
                    {j > 0 && <br />}
                    {inline(l)}
                  </span>
                ))}
              </p>
            )
          })}
          <hr />
          <h3>Keyboard</h3>
          <p>Press [ to hide or show the side panel. It does nothing while you are typing in a field.</p>
        </div>
      </dialog>
    </GlossaryContext.Provider>
  )
}

/**
 * An inline term with a dotted underline. Hovering or focusing it shows its first sentence in a small card;
 * a click opens its full entry in the side sheet.
 */
export function Term({ term, children }: { term: string; children: ReactNode }) {
  const open = useGlossary()
  const short = shortFor(term)
  return (
    <span className="term">
      <button type="button" className="term-link" onClick={() => open(term)}>
        {children}
      </button>
      {short && (
        <span className="term-card" role="tooltip">
          {short}
        </span>
      )}
    </span>
  )
}
