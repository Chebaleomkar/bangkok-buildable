import raw from './how-it-works.md?raw'

/**
 * The How it works text (gm-researcher's research/how-it-works.md, copied here) read into blocks. The file uses a
 * small part of Markdown: "## " headings, paragraphs, "- " and "1. " lists, **bold** lead-ins and bare URLs.
 */
export type Inline = { kind: 'text'; text: string } | { kind: 'bold'; text: string } | { kind: 'link'; url: string; text: string }
export type Block = { kind: 'p'; inline: Inline[] } | { kind: 'ul' | 'ol'; items: Inline[][] }
export interface Section {
  id: string
  title: string
  blocks: Block[]
}

/** The link text for a bare URL: its site name, so long addresses don't fill the page. */
export function linkLabel(url: string): string {
  const u = new URL(url)
  if (u.hostname === 'web.archive.org') return 'archived copy'
  return u.hostname.replace(/^www\./, '')
}

const URL_OR_BOLD = /\*\*(.+?)\*\*|(https?:\/\/[^\s)]+[^\s).,;])/g

export function inline(text: string): Inline[] {
  const out: Inline[] = []
  let at = 0
  for (const m of text.matchAll(URL_OR_BOLD)) {
    if (m.index > at) out.push({ kind: 'text', text: text.slice(at, m.index) })
    out.push(m[1] !== undefined ? { kind: 'bold', text: m[1] } : { kind: 'link', url: m[2], text: linkLabel(m[2]) })
    at = m.index + m[0].length
  }
  if (at < text.length) out.push({ kind: 'text', text: text.slice(at) })
  return out
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

export function parse(md: string): { title: string; sections: Section[] } {
  let title = ''
  const sections: Section[] = []
  for (const chunk of md.replace(/\r/g, '').split(/\n{2,}/)) {
    const text = chunk.trim()
    if (!text) continue
    if (text.startsWith('# ')) title = text.slice(2).trim()
    else if (text.startsWith('## ')) sections.push({ id: slug(text.slice(3)), title: text.slice(3).trim(), blocks: [] })
    else {
      const section = sections[sections.length - 1]
      if (!section) continue
      const lines = text.split('\n')
      if (lines.every((l) => /^- /.test(l))) section.blocks.push({ kind: 'ul', items: lines.map((l) => inline(l.slice(2))) })
      else if (lines.every((l) => /^\d+\. /.test(l))) section.blocks.push({ kind: 'ol', items: lines.map((l) => inline(l.replace(/^\d+\. /, ''))) })
      else section.blocks.push({ kind: 'p', inline: inline(lines.join(' ')) })
    }
  }
  return { title, sections }
}

export const HOW_IT_WORKS = parse(raw)
