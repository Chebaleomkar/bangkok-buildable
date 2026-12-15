import { expect, test } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { ErrorBoundary } from './ErrorBoundary'

test('after a throw, the boundary shows the reload message instead of its children', () => {
  const b = new ErrorBoundary({ children: <p>map</p>, scope: 'map' })
  expect(renderToStaticMarkup(<>{b.render()}</>)).toContain('map')
  b.state = ErrorBoundary.getDerivedStateFromError(new Error('boom'))
  const html = renderToStaticMarkup(<>{b.render()}</>)
  expect(html).toContain('Something went wrong. Reload the plot.')
  expect(html).toContain('Reload</button>')
  expect(html).not.toContain('<p>map</p>')
})
