import { afterEach, expect, it, vi } from 'vitest'
import { createSiteLoader, type SiteStatus } from './sites'

afterEach(() => vi.unstubAllGlobals())

it('reports a failed baked extract instead of staying idle', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('missing', { status: 404 })))
  const statuses: SiteStatus[] = []
  const loader = createSiteLoader(() => {}, (s) => statuses.push(s))
  await vi.waitFor(() => expect(statuses).toHaveLength(1))
  expect(statuses[0]).toMatchObject({ state: 'baked-error', message: expect.stringContaining('HTTP 404') })
  loader.dispose()
})
