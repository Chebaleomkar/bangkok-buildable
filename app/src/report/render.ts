import { PAGE, PdfDoc, jpegFromDataUrl, textWidth, wrap, type Font, type Rgb } from './pdf'
import type { ReportDoc } from './content'

const MUTED: Rgb = [110, 104, 96]
const SAND: Rgb = [246, 241, 233]
const RULE_LINE: Rgb = [222, 214, 202]
const PASS: Rgb = [33, 128, 84]
const FAIL: Rgb = [190, 50, 40]
const LINK: Rgb = [24, 92, 170]

/** The two colours the app's theme sets (CSS --ink and --accent); the rest stay neutral. */
export interface ReportTheme {
  ink: Rgb
  accent: Rgb
}
export const DEFAULT_THEME: ReportTheme = { ink: [33, 31, 28], accent: [214, 98, 36] }
// Set once per render; rendering is synchronous, so one report never sees another's colours.
let INK: Rgb = DEFAULT_THEME.ink
let ACCENT: Rgb = DEFAULT_THEME.accent

/** "#rgb", "#rrggbb" or "rgb(r, g, b)" as numbers, or null for anything else (a named colour, a variable). */
export function parseColour(css: string | null | undefined): Rgb | null {
  const s = (css ?? '').trim()
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(s)
  if (hex) {
    const h = hex[1].length === 3 ? [...hex[1]].map((c) => c + c).join('') : hex[1]
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as Rgb
  }
  const rgb = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i.exec(s)
  return rgb ? [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])] : null
}

const M = 48
const WIDTH = PAGE.width - 2 * M
const BOTTOM = PAGE.height - 56
/** Space a heading takes: the gap above, the title and its rule. */
const HEADING_H = 44

/** Lays the report out top to bottom, starting a new page whenever the next block would not fit. */
class Flow {
  y = M

  readonly pdf: PdfDoc

  constructor(pdf: PdfDoc) {
    this.pdf = pdf
  }

  need(h: number) {
    if (this.y + h > BOTTOM) {
      this.pdf.addPage()
      this.y = M
    }
  }

  gap(h: number) {
    this.y += h
  }

  /** Wrapped text; returns the height used. */
  para(text: string, o: { size?: number; font?: Font; color?: Rgb; x?: number; width?: number; lead?: number } = {}) {
    const size = o.size ?? 10
    const lead = o.lead ?? size * 1.4
    const x = o.x ?? M
    const lines = wrap(text, o.font ?? 'regular', size, o.width ?? WIDTH - (x - M))
    for (const line of lines) {
      this.need(lead)
      this.pdf.text(line, x, this.y + size, { size, font: o.font, color: o.color ?? INK })
      this.y += lead
    }
  }

  /** Height of `text` as para() would lay it out. */
  height(text: string, o: { size?: number; font?: Font; x?: number; width?: number; lead?: number } = {}) {
    const size = o.size ?? 10
    const x = o.x ?? M
    return wrap(text, o.font ?? 'regular', size, o.width ?? WIDTH - (x - M)).length * (o.lead ?? size * 1.4)
  }

  /**
   * A section heading, kept on the same page as the first `keepWith` points of what follows: if both don't
   * fit in the space left, the heading starts the next page rather than sitting alone at the bottom.
   */
  heading(text: string, keepWith: number) {
    this.need(HEADING_H + keepWith)
    this.gap(14)
    this.pdf.text(text, M, this.y + 13, { size: 13, font: 'bold', color: INK })
    this.y += 20
    this.pdf.line(M, this.y, M + WIDTH, this.y, { color: RULE_LINE, width: 0.8 })
    this.y += 10
  }

  /** A link line: blue text with a clickable area. */
  linkText(label: string, url: string, x: number, size = 8.5) {
    const w = Math.min(textWidth(label, 'regular', size), PAGE.width - M - x)
    this.pdf.text(label, x, this.y + size, { size, color: LINK })
    this.pdf.link(x, this.y, w, size * 1.3, url)
    return w
  }
}

/** The mark: a plot outline with a block rising from it. */
function logo(pdf: PdfDoc, x: number, y: number) {
  const s = 22
  pdf.line(x, y + s * 0.55, x + s * 0.55, y + s, { color: INK, width: 1.4 })
  pdf.line(x + s * 0.55, y + s, x + s, y + s * 0.62, { color: INK, width: 1.4 })
  pdf.line(x + s, y + s * 0.62, x + s * 0.45, y + s * 0.2, { color: INK, width: 1.4 })
  pdf.line(x + s * 0.45, y + s * 0.2, x, y + s * 0.55, { color: INK, width: 1.4 })
  pdf.rect(x + s * 0.36, y + s * 0.06 - 2, s * 0.26, s * 0.56, ACCENT)
}

function header(flow: Flow, doc: ReportDoc) {
  const { pdf } = flow
  logo(pdf, M, M - 4)
  pdf.text('Plotwise', M + 30, M + 13, { size: 18, font: 'bold', color: INK })
  pdf.text('Bangkok', M + 30 + textWidth('Plotwise', 'bold', 18) + 6, M + 13, { size: 10, color: MUTED })
  const right = `Feasibility report · ${doc.date}`
  pdf.text(right, M + WIDTH - textWidth(right, 'regular', 9), M + 12, { size: 9, color: MUTED })
  flow.y = M + 30
  pdf.line(M, flow.y, M + WIDTH, flow.y, { color: INK, width: 1 })
  flow.gap(16)
}

function mapImage(flow: Flow, dataUrl: string | null | undefined) {
  const jpeg = dataUrl ? jpegFromDataUrl(dataUrl) : null
  if (!jpeg || jpeg.width === 0 || jpeg.height === 0) return
  const h = Math.min(WIDTH * (jpeg.height / jpeg.width), 300)
  const w = h * (jpeg.width / jpeg.height)
  flow.need(h + 20)
  flow.pdf.rect(M, flow.y, WIDTH, h, SAND)
  flow.pdf.image(jpeg, M + (WIDTH - w) / 2, flow.y, w, h)
  flow.y += h + 4
  flow.para('The plot and its allowed envelope among the neighbouring buildings (OpenStreetMap).', { size: 8, color: MUTED })
  flow.gap(6)
}

function headline(flow: Flow, doc: ReportDoc) {
  const { pdf } = flow
  const h = doc.headline
  const boxH = 96
  flow.need(boxH + 10)
  const top = flow.y
  pdf.rect(M, top, WIDTH, boxH, SAND)
  pdf.rect(M, top, 4, boxH, ACCENT)
  pdf.text(h.kicker, M + 18, top + 22, { size: 10, color: MUTED })
  pdf.text(h.figure, M + 18, top + 58, { size: 32, font: 'bold', color: INK })
  const colW = (WIDTH - 250) / 2
  h.figures.forEach((f, i) => {
    const x = M + 250 + (i % 2) * colW
    const y = top + 24 + Math.floor(i / 2) * 36
    pdf.text(f.label, x, y, { size: 8.5, color: MUTED })
    pdf.text(f.value, x, y + 15, { size: 12, font: 'bold', color: INK })
  })
  flow.y = top + boxH + 8
  if (h.note) flow.para(h.note, { size: 9.5 })
}

function keyValues(flow: Flow, rows: { label: string; value: string }[]) {
  const labelW = 150
  for (const r of rows) {
    const lines = r.value.split('\n')
    flow.need(14 * lines.length + 2)
    flow.pdf.text(r.label, M, flow.y + 10, { size: 9.5, color: MUTED })
    for (const line of lines) {
      flow.para(line, { size: 10, x: M + labelW, lead: 14 })
    }
    flow.gap(2)
  }
}

function designs(flow: Flow, doc: ReportDoc) {
  if (doc.designs.length === 0) {
    flow.para('The designs were not ready when this report was made.', { color: MUTED })
    return
  }
  for (const d of doc.designs) {
    flow.need(34)
    const { pdf } = flow
    const colour = d.verdict === 'Pass' ? PASS : d.verdict === 'Fail' ? FAIL : MUTED
    const badge = d.verdict
    const bw = textWidth(badge, 'bold', 8.5) + 12
    pdf.rect(M + WIDTH - bw, flow.y + 1, bw, 14, colour)
    pdf.text(badge, M + WIDTH - bw + 6, flow.y + 11, { size: 8.5, font: 'bold', color: [255, 255, 255] })
    pdf.text(d.name, M, flow.y + 11, { size: 11, font: 'bold', color: INK })
    flow.y += 17
    flow.para(d.detail, { size: 9.5, color: MUTED, width: WIDTH - bw - 10 })
    if (d.failed.length) flow.para(`Fails: ${d.failed.join('; ')}.`, { size: 9.5, color: FAIL })
    flow.gap(6)
  }
}

/** The height of the first design card, or of the "not ready" line. */
function designHeight(flow: Flow, doc: ReportDoc) {
  const d = doc.designs[0]
  if (!d) return 14
  const bw = textWidth(d.verdict, 'bold', 8.5) + 12
  const detail = flow.height(d.detail, { size: 9.5, width: WIDTH - bw - 10 })
  const failed = d.failed.length ? flow.height(`Fails: ${d.failed.join('; ')}.`, { size: 9.5 }) : 0
  return Math.max(34, 17 + detail + failed + 6)
}

/** The height of the first rule entry. */
function ruleHeight(flow: Flow, doc: ReportDoc) {
  const r = doc.rules[0]
  if (!r) return 0
  const name = flow.height(r.name, { size: 10, font: 'bold', lead: 13 })
  const source = flow.height(`${r.source}${r.source ? '. ' : ''}${r.status}.`, { size: 9, lead: 12 })
  return Math.max(44, name + source + (r.url ? 12 : 0) + 6)
}

function rules(flow: Flow, doc: ReportDoc) {
  for (const r of doc.rules) {
    flow.need(44)
    flow.para(r.name, { size: 10, font: 'bold', lead: 13 })
    flow.para(`${r.source}${r.source ? '. ' : ''}${r.status}.`, { size: 9, color: MUTED, lead: 12 })
    if (r.url) {
      flow.need(12)
      const w = flow.linkText('Official source', r.url, M)
      if (r.archiveUrl) {
        flow.pdf.text('·', M + w + 5, flow.y + 8.5, { size: 8.5, color: MUTED })
        flow.linkText('Archived copy', r.archiveUrl, M + w + 13)
      }
      flow.y += 12
    }
    flow.gap(6)
  }
}

function footers(pdf: PdfDoc, doc: ReportDoc) {
  const total = pdf.pageCount
  for (let i = 1; i <= total; i++) {
    pdf.goToPage(i)
    const y = PAGE.height - 30
    pdf.line(M, y - 12, M + WIDTH, y - 12, { color: RULE_LINE, width: 0.6 })
    pdf.text(`Plotwise · ${doc.date} · Feasibility study, not a permit review`, M, y, { size: 7.5, color: MUTED })
    const page = `Page ${i} of ${total}`
    pdf.text(page, M + WIDTH - textWidth(page, 'regular', 7.5), y, { size: 7.5, color: MUTED })
  }
}

/** The report as PDF bytes. */
export function renderReport(doc: ReportDoc, mapDataUrl?: string | null, theme: Partial<ReportTheme> = {}): Uint8Array {
  INK = theme.ink ?? DEFAULT_THEME.ink
  ACCENT = theme.accent ?? DEFAULT_THEME.accent
  const pdf = new PdfDoc(`Plotwise feasibility report, ${doc.date}`)
  const flow = new Flow(pdf)
  header(flow, doc)
  mapImage(flow, mapDataUrl)
  headline(flow, doc)

  flow.heading('The plot', 14 * (doc.plot[0]?.value.split('\n').length ?? 1) + 2)
  keyValues(flow, doc.plot)

  flow.heading('How the answer is reached', doc.summary.length ? flow.height(doc.summary[0]) : 0)
  for (const p of doc.summary) {
    flow.para(p)
    flow.gap(4)
  }

  flow.heading('Designs', designHeight(flow, doc))
  designs(flow, doc)

  flow.heading('Rules and sources', ruleHeight(flow, doc))
  rules(flow, doc)

  flow.heading('What this report does not check', doc.limits.length ? flow.height(doc.limits[0], { size: 9.5, x: M + 11 }) : 0)
  for (const l of doc.limits) {
    flow.need(14)
    flow.pdf.text('•', M, flow.y + 9.5, { size: 9.5, color: MUTED })
    flow.para(l, { size: 9.5, x: M + 11 })
    flow.gap(2)
  }

  flow.heading('Disclaimer', flow.height(doc.disclaimer, { size: 9.5 }))
  flow.para(doc.disclaimer, { size: 9.5 })

  footers(pdf, doc)
  return pdf.bytes()
}
