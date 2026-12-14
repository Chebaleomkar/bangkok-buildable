// Drives the real Terra Draw polygon mode through a fake adapter at zoom-19 scale and checks that short
// edges survive with the app's setting. Run from app/: npx tsx scripts/check-draw.mts
import { TerraDraw, TerraDrawPolygonMode, TerraDrawSelectMode, ValidateNotSelfIntersecting } from 'terra-draw'
import { settleOutline } from '../src/settleOutline.ts'
import { DRAW_POINTER_DISTANCE_PX } from '../src/drawConfig.ts'

const M_PER_PX = (156543.03 * Math.cos((13.738 * Math.PI) / 180)) / 2 ** 19 // zoom 19
const LNG0 = 100.56, LAT0 = 13.738
const KX = 111320 * Math.cos((LAT0 * Math.PI) / 180), KY = 110574
const project = (lng: number, lat: number) => ({ x: ((lng - LNG0) * KX) / M_PER_PX, y: (-(lat - LAT0) * KY) / M_PER_PX })
const unproject = (x: number, y: number) => ({ lng: LNG0 + (x * M_PER_PX) / KX, lat: LAT0 - (y * M_PER_PX) / KY })

function run(pointerDistance: number | undefined, metres: [number, number][], finish: 'first' | 'enter' | 'double') {
  let cb: any
  const adapter: any = {
    project, unproject, setCursor() {}, getLngLatFromEvent() { return null }, setDoubleClickToZoom() {},
    getMapEventElement() { return {} }, register(c: any) { cb = c; c.onReady?.() }, unregister() {}, render() {}, clear() {},
    getCoordinatePrecision() { return 9 },
  }
  const draw = new TerraDraw({ adapter, modes: [new TerraDrawPolygonMode(pointerDistance === undefined ? {} : { pointerDistance })] })
  draw.start(); draw.setMode('polygon')
  let finished: any = null
  draw.on('finish', (id: any) => { finished = draw.getSnapshot().find((f: any) => f.id === id) })
  const ev = (m: [number, number]) => {
    const x = m[0] / M_PER_PX, y = -m[1] / M_PER_PX
    const { lng, lat } = unproject(x, y)
    return { lng, lat, containerX: x, containerY: y, button: 'left', heldKeys: [], isContextMenu: false }
  }
  const pts = finish === 'first' ? [...metres, metres[0]] : finish === 'double' ? [...metres, metres[metres.length - 1]] : metres
  for (const m of pts) { if (finished) break; cb.onMouseMove(ev(m)); cb.onClick(ev(m)) }
  if (!finished && finish === 'enter') cb.onKeyUp({ key: 'Enter', heldKeys: [], preventDefault() {} })
  if (!finished) return 'not finished'
  const ring = finished.geometry.coordinates[0].slice(0, -1).map(([lng, lat]: number[]) => [((lng - LNG0) * KX), ((lat - LAT0) * KY)])
  let a = 0
  for (let i = 0; i < ring.length; i++) { const [x1, y1] = ring[i], [x2, y2] = ring[(i + 1) % ring.length]; a += x1 * y2 - x2 * y1 }
  return `${ring.length} corners, ${Math.abs(a / 2).toFixed(0)} m²`
}

const qa: [number, number][] = [[40, 0], [80, 0], [80, 3], [0, 3], [0, 0]]
const shortEdge: [number, number][] = [[0, 0], [18.7, 0], [18.7, 4.3], [25, 4.3], [25, 30], [0, 30]]
const cases: [string, string][] = [
  ['QA repro, close on first corner', run(DRAW_POINTER_DISTANCE_PX, qa, 'first')],
  ['QA repro, Enter to finish', run(DRAW_POINTER_DISTANCE_PX, qa, 'enter')],
  ['QA repro, double-click last', run(DRAW_POINTER_DISTANCE_PX, qa, 'double')],
  ['4.3 m edge, close on first corner', run(DRAW_POINTER_DISTANCE_PX, shortEdge, 'first')],
]
const expect = ['5 corners, 240 m²', '5 corners, 240 m²', '5 corners, 240 m²', '6 corners, 723 m²']
let failed = 0
cases.forEach(([name, got], i) => {
  const ok = got === expect[i]
  if (!ok) failed++
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${got}${ok ? '' : ` (expected ${expect[i]})`}`)
})

// The live corner counter, read the way MapView reads it: polygon mode's count, one microtask after 'change'.
async function cornersShown(clicks: number) {
  let cb: any
  const adapter: any = {
    project, unproject, setCursor() {}, getLngLatFromEvent() { return null }, setDoubleClickToZoom() {},
    getMapEventElement() { return {} }, register(c: any) { cb = c; c.onReady?.() }, unregister() {}, render() {}, clear() {},
    getCoordinatePrecision() { return 9 },
  }
  const mode = new TerraDrawPolygonMode({ pointerDistance: DRAW_POINTER_DISTANCE_PX })
  const draw = new TerraDraw({ adapter, modes: [mode] })
  draw.start(); draw.setMode('polygon')
  let shown: number | null = null
  draw.on('change', () => queueMicrotask(() => { shown = (mode as any).currentCoordinate }))
  const square: [number, number][] = [[0, 0], [30, 0], [30, 30], [0, 30]]
  for (const [x, y] of square.slice(0, clicks)) {
    const { lng, lat } = unproject(x / M_PER_PX, -y / M_PER_PX)
    const e = { lng, lat, containerX: x / M_PER_PX, containerY: -y / M_PER_PX, button: 'left', heldKeys: [], isContextMenu: false }
    cb.onMouseMove(e); cb.onClick(e) // no move after the click: the cursor sits on the new corner
    await Promise.resolve()
  }
  await Promise.resolve()
  return shown
}
for (const n of [1, 2, 3, 4]) {
  const got = await cornersShown(n)
  const ok = got === n
  if (!ok) failed++
  console.log(`${ok ? 'ok  ' : 'FAIL'} counter after ${n} click${n > 1 ? 's' : ''}: ${got}`)
}

// QA's reshape repro: 40 x 60 rectangle, drag corner (40,60) to (20,-30) and release. Terra Draw clamps the
// crossing drag and may not raise 'finish'; the app settles on pointerup with settleOutline, as here.
function reshape() {
  let cb: any
  const adapter: any = {
    project, unproject, setCursor() {}, getLngLatFromEvent() { return null }, setDoubleClickToZoom() {},
    getMapEventElement() { return {} }, register(c: any) { cb = c; c.onReady?.() }, unregister() {}, render() {}, clear() {},
    getCoordinatePrecision() { return 9 },
  }
  const guard = (f: any) => ValidateNotSelfIntersecting(f)
  const draw = new TerraDraw({
    adapter,
    modes: [
      new TerraDrawPolygonMode({ validation: guard }),
      new TerraDrawSelectMode({ flags: { polygon: { feature: { validation: guard, coordinates: { draggable: true } } } } }),
    ],
  })
  draw.start()
  const toLngLat = ([x, y]: number[]) => { const { lng, lat } = unproject(x / M_PER_PX, -y / M_PER_PX); return [Math.round(lng * 1e9) / 1e9, Math.round(lat * 1e9) / 1e9] }
  const rect = [[0, 0], [40, 0], [40, 60], [0, 60]].map(toLngLat) as [number, number][]
  const [added] = draw.addFeatures([{ type: 'Feature', geometry: { type: 'Polygon', coordinates: [[...rect, rect[0]]] }, properties: { mode: 'polygon' } }] as any)
  const id = added.id as string
  draw.setMode('select'); draw.selectFeature(id)
  let finished = false
  draw.on('finish', () => { finished = true })
  const ev = ([x, y]: number[]) => { const { lng, lat } = unproject(x / M_PER_PX, -y / M_PER_PX); return { lng, lat, containerX: x / M_PER_PX, containerY: -y / M_PER_PX, button: 'left', heldKeys: [], isContextMenu: false } }
  const noop = () => {}
  cb.onDragStart(ev([40, 60]), noop)
  for (let t = 1; t <= 3000; t++) cb.onDrag(ev([40 - 20 * t / 3000, 60 - 90 * t / 3000]), noop)
  cb.onDragEnd(ev([20, -30]), noop)
  const after = (draw.getSnapshotFeature(id)!.geometry.coordinates[0] as number[][]).slice(0, -1).map(([lng, lat]) => [((lng - LNG0) * KX).toFixed(1), ((lat - LAT0) * KY).toFixed(1)].join(',')).join(' ')
  const first = settleOutline(draw, id, rect)
  const again = first.kind === 'reverted' ? settleOutline(draw, first.id, rect) : first
  return { finished, after, first: first.kind, again: again.kind }
}
const rs = reshape()
console.log(`     reshape repro: finish ${rs.finished ? 'fired' : 'did not fire'}; outline after the drag: ${rs.after}`)
for (const [name, ok] of [['reshape settles by putting the outline back', rs.first === 'reverted'], ['settling again leaves it sound (idempotent)', rs.again === 'sound']] as const) {
  if (!ok) failed++
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${name.startsWith('reshape') ? rs.first : rs.again}`)
}

console.log(`Terra Draw default 40 px on the QA repro: ${run(undefined, qa, 'first')} (the bug)`)
process.exit(failed ? 1 : 0)
