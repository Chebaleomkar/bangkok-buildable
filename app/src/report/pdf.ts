/**
 * A small PDF writer: A4 pages, the two standard Helvetica fonts, text, filled rectangles, lines, link areas
 * and one kind of image (JPEG, embedded as it is). Enough for the report, with no dependency, so the report
 * chunk stays a few kilobytes.
 */

export const PAGE = { width: 595.28, height: 841.89 }

export type Font = 'regular' | 'bold'
export type Rgb = [number, number, number]

/** Helvetica and Helvetica-Bold advance widths (1/1000 em) for codes 32 to 126, from the standard AFM files. */
const WIDTHS: Record<Font, number[]> = {
  regular: [
    278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
    1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
    333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
  ],
  bold: [
    278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611,
    975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556,
    333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584,
  ],
}

/** Characters outside ASCII that WinAnsiEncoding carries, with their byte. Anything else prints as "?". */
const WIN_ANSI: Record<string, number> = {
  '€': 0x80, '…': 0x85, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97,
  ' ': 0xa0, '°': 0xb0, '²': 0xb2, '³': 0xb3, '·': 0xb7, '±': 0xb1, 'é': 0xe9,
}

/** The WinAnsi byte for each character of `text`. */
export function encode(text: string): number[] {
  return [...text].map((ch) => {
    const c = ch.charCodeAt(0)
    if (c >= 32 && c <= 126) return c
    return WIN_ANSI[ch] ?? 0x3f
  })
}

/** Width of `text` in points at `size`. Non-ASCII characters count as an average glyph. */
export function textWidth(text: string, font: Font, size: number): number {
  let w = 0
  for (const b of encode(text)) w += b >= 32 && b <= 126 ? WIDTHS[font][b - 32] : 556
  return (w * size) / 1000
}

/** Split `text` into lines no wider than `width`, breaking at spaces (a word longer than a line stays whole). */
export function wrap(text: string, font: Font, size: number, width: number): string[] {
  const lines: string[] = []
  for (const para of text.split('\n')) {
    let line = ''
    for (const word of para.split(/ +/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word
      if (line && textWidth(next, font, size) > width) {
        lines.push(line)
        line = word
      } else line = next
    }
    lines.push(line)
  }
  return lines
}

const pdfString = (text: string) =>
  '(' + encode(text).map((b) => (b === 0x28 || b === 0x29 || b === 0x5c ? '\\' + String.fromCharCode(b) : String.fromCharCode(b))).join('') + ')'

const n = (x: number) => (Math.round(x * 100) / 100).toString()
const colour = (c: Rgb) => c.map((v) => n(v / 255)).join(' ')

export interface Jpeg {
  bytes: Uint8Array
  width: number
  height: number
  components: number
}

/** Reads a JPEG's size and colour components from its start-of-frame marker, or null if it is not a JPEG. */
export function readJpeg(bytes: Uint8Array): Jpeg | null {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return null
  let i = 2
  while (i + 9 < bytes.length) {
    if (bytes[i] !== 0xff) return null
    const marker = bytes[i + 1]
    const length = (bytes[i + 2] << 8) | bytes[i + 3]
    // SOF0 to SOF15, except DHT (C4), JPG (C8) and DAC (CC), carry the frame size.
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { bytes, height: (bytes[i + 5] << 8) | bytes[i + 6], width: (bytes[i + 7] << 8) | bytes[i + 8], components: bytes[i + 9] }
    }
    i += 2 + length
  }
  return null
}

/** A JPEG data URL as bytes, or null for anything else. */
export function jpegFromDataUrl(url: string): Jpeg | null {
  const m = /^data:image\/jpe?g;base64,(.*)$/s.exec(url)
  if (!m) return null
  const bin = atob(m[1])
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return readJpeg(bytes)
}

interface Page {
  ops: string[]
  links: { x: number; y: number; w: number; h: number; url: string }[]
}

/** Coordinates are in points from the top-left corner of the page; the writer flips them for PDF. */
export class PdfDoc {
  private pages: Page[] = []
  private images: Jpeg[] = []

  private title: string

  constructor(title: string) {
    this.title = title
    this.addPage()
  }

  get pageCount() {
    return this.pages.length
  }

  private current = 0

  private get page() {
    return this.pages[this.current]
  }

  addPage() {
    this.pages.push({ ops: [], links: [] })
    this.current = this.pages.length - 1
  }

  /** Draw on an earlier page (1-based) from now on, for footers once the page count is known. */
  goToPage(index: number) {
    this.current = index - 1
  }

  text(text: string, x: number, y: number, o: { size: number; font?: Font; color?: Rgb }) {
    const f = o.font === 'bold' ? 'F2' : 'F1'
    this.page.ops.push(`BT ${colour(o.color ?? [0, 0, 0])} rg /${f} ${n(o.size)} Tf ${n(x)} ${n(PAGE.height - y)} Td ${pdfString(text)} Tj ET`)
  }

  rect(x: number, y: number, w: number, h: number, fill: Rgb) {
    this.page.ops.push(`${colour(fill)} rg ${n(x)} ${n(PAGE.height - y - h)} ${n(w)} ${n(h)} re f`)
  }

  line(x1: number, y1: number, x2: number, y2: number, o: { color: Rgb; width: number }) {
    this.page.ops.push(`${colour(o.color)} RG ${n(o.width)} w ${n(x1)} ${n(PAGE.height - y1)} m ${n(x2)} ${n(PAGE.height - y2)} l S`)
  }

  link(x: number, y: number, w: number, h: number, url: string) {
    this.page.links.push({ x, y, w, h, url })
  }

  image(jpeg: Jpeg, x: number, y: number, w: number, h: number) {
    this.images.push(jpeg)
    this.page.ops.push(`q ${n(w)} 0 0 ${n(h)} ${n(x)} ${n(PAGE.height - y - h)} cm /Im${this.images.length} Do Q`)
  }

  /** The finished file. */
  bytes(): Uint8Array {
    const chunks: Uint8Array[] = []
    const offsets: number[] = []
    let length = 0
    const push = (b: Uint8Array) => {
      chunks.push(b)
      length += b.length
    }
    const latin1 = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0) & 0xff)
    const obj = (id: number, body: string, stream?: Uint8Array) => {
      offsets[id] = length
      push(latin1(`${id} 0 obj\n${body}\n`))
      if (stream) {
        push(latin1('stream\n'))
        push(stream)
        push(latin1('\nendstream\n'))
      }
      push(latin1('endobj\n'))
    }

    // Object numbers: 1 catalog, 2 page tree, 3 and 4 fonts, 5 info, then images, then per page: page, content, links.
    const firstImage = 6
    const firstPage = firstImage + this.images.length
    const pageIds: number[] = []
    let next = firstPage
    const plan = this.pages.map((p) => {
      const ids = { page: next++, content: next++, links: p.links.map(() => next++) }
      pageIds.push(ids.page)
      return ids
    })

    push(latin1('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n'))
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>')
    obj(2, `<< /Type /Pages /Count ${pageIds.length} /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] >>`)
    obj(3, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>')
    obj(4, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>')
    obj(5, `<< /Title ${pdfString(this.title)} /Producer (Plotwise) >>`)
    this.images.forEach((im, i) => {
      const space = im.components === 1 ? '/DeviceGray' : im.components === 4 ? '/DeviceCMYK' : '/DeviceRGB'
      obj(firstImage + i, `<< /Type /XObject /Subtype /Image /Width ${im.width} /Height ${im.height} /ColorSpace ${space} /BitsPerComponent 8 /Filter /DCTDecode /Length ${im.bytes.length} >>`, im.bytes)
    })
    const xobjects = this.images.map((_, i) => `/Im${i + 1} ${firstImage + i} 0 R`).join(' ')
    this.pages.forEach((p, i) => {
      const ids = plan[i]
      const annots = ids.links.length ? ` /Annots [${ids.links.map((id) => `${id} 0 R`).join(' ')}]` : ''
      obj(
        ids.page,
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(PAGE.width)} ${n(PAGE.height)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >>${xobjects ? ` /XObject << ${xobjects} >>` : ''} >> /Contents ${ids.content} 0 R${annots} >>`,
      )
      const content = latin1(p.ops.join('\n'))
      obj(ids.content, `<< /Length ${content.length} >>`, content)
      p.links.forEach((l, j) => {
        const rect = [l.x, PAGE.height - l.y - l.h, l.x + l.w, PAGE.height - l.y].map(n).join(' ')
        obj(ids.links[j], `<< /Type /Annot /Subtype /Link /Rect [${rect}] /Border [0 0 0] /A << /S /URI /URI ${pdfString(l.url)} >> >>`)
      })
    })

    const xref = length
    const count = next
    const rows = ['0000000000 65535 f ']
    for (let id = 1; id < count; id++) rows.push(`${String(offsets[id]).padStart(10, '0')} 00000 n `)
    push(latin1(`xref\n0 ${count}\n${rows.join('\n')}\ntrailer\n<< /Size ${count} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xref}\n%%EOF\n`))

    const out = new Uint8Array(length)
    let at = 0
    for (const c of chunks) {
      out.set(c, at)
      at += c.length
    }
    return out
  }
}
