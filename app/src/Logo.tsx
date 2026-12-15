/**
 * The Plotwise mark: a plot outline on the ground with a block rising from it, in the accent. The same
 * drawing is public/favicon.svg.
 */
export function LogoMark({ size = 24 }: { size?: number }) {
  return (
    <svg className="logo-mark" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path d="M12 11.2 21.5 15.6 12 20 2.5 15.6Z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M8 15.6 12 17.5V10.4L8 8.5Z" fill="var(--accent-ink, #9a3412)" />
      <path d="M12 17.5 16 15.6V8.5L12 10.4Z" fill="var(--accent, #c2410c)" />
      <path d="M8 8.5 12 6.6 16 8.5 12 10.4Z" fill="#f9a26b" />
    </svg>
  )
}

/** "Plotwise" with its city tag. `as` sets the element, so the hero can make it the page's h1. */
export function Logo({ as: Tag = 'span', size = 24 }: { as?: 'span' | 'h1' | 'p'; size?: number }) {
  return (
    <Tag className="logo" translate="no">
      <LogoMark size={size} />
      <span className="logo-word">Plotwise</span>
      <span className="logo-city">Bangkok</span>
    </Tag>
  )
}
