import { expect, test } from 'vitest'
import { modelFile } from './modelFile'
import { fromUtm, toUtm, type Pt } from '../geo'

test('the model file is a GLB with the plot and envelope as named nodes', () => {
  const o = toUtm([100.5605, 13.7375])
  const sq: Pt[] = [[0, 0], [30, 0], [30, 30], [0, 30]].map(([x, y]) => fromUtm([o[0] + x, o[1] + y]))
  const bytes = modelFile(sq, [{ storey: 1, baseZ: 0, topZ: 3, areaM2: 900, withinCap: true, polygon: [sq.map(([x, y]) => [x, y, 0] as [number, number, number])] }], null, [])
  expect(new TextDecoder().decode(bytes.slice(0, 4))).toBe('glTF')
  const jsonLength = new DataView(bytes.buffer, bytes.byteOffset).getUint32(12, true)
  const gltf = JSON.parse(new TextDecoder().decode(bytes.slice(20, 20 + jsonLength)))
  expect(gltf.nodes.map((n: { name: string }) => n.name)).toEqual(['plot', 'envelope'])
})
