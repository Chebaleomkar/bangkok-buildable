import { HOW_IT_WORKS, type Inline } from './content'
import './howItWorks.css'

function Text({ parts }: { parts: Inline[] }) {
  return (
    <>
      {parts.map((p, i) =>
        p.kind === 'bold' ? (
          <strong key={i}>{p.text}</strong>
        ) : p.kind === 'link' ? (
          <a key={i} href={p.url} target="_blank" rel="noreferrer">
            {p.text}
          </a>
        ) : (
          p.text
        ),
      )}
    </>
  )
}

/** The How it works page body: data sources, the method, accuracy, limits and credits. The page around it is the caller's. */
export function HowItWorks() {
  const { title, sections } = HOW_IT_WORKS
  return (
    <article className="hiw" aria-labelledby="hiw-title">
      <h1 id="hiw-title" className="hiw-title">{title}</h1>
      <nav className="hiw-toc" aria-label="On this page">
        {sections.map((s) => (
          <a key={s.id} href={`#hiw-${s.id}`}>{s.title}</a>
        ))}
      </nav>
      {sections.map((s) => (
        <section key={s.id} id={`hiw-${s.id}`} className="hiw-section" aria-labelledby={`hiw-h-${s.id}`}>
          <h2 id={`hiw-h-${s.id}`}>{s.title}</h2>
          {s.blocks.map((b, i) =>
            b.kind === 'p' ? (
              <p key={i}><Text parts={b.inline} /></p>
            ) : b.kind === 'ul' ? (
              <ul key={i}>{b.items.map((it, j) => <li key={j}><Text parts={it} /></li>)}</ul>
            ) : (
              <ol key={i}>{b.items.map((it, j) => <li key={j}><Text parts={it} /></li>)}</ol>
            ),
          )}
        </section>
      ))}
    </article>
  )
}
