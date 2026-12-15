import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/geist'
// The drawing-sheet serif for the number and the headings (normal and italic).
import '@fontsource-variable/fraunces'
import '@fontsource-variable/fraunces/wght-italic.css'
import '@fontsource/ibm-plex-sans-thai-looped/400.css'
import '@fontsource/ibm-plex-sans-thai-looped/500.css'
import './index.css'
import App from './App.tsx'
import { GlossaryProvider } from './Glossary'
import { ErrorBoundary } from './ErrorBoundary'

// MapLibre and luma.gl each watch the map canvas with a ResizeObserver. When one resizes the canvas,
// the other's callback is pushed to the next frame and Chrome reports "ResizeObserver loop completed
// with undelivered notifications" as a window error. No update is lost; the spec just defers it. The
// observers are inside the libraries, so filter this one message rather than leave it as noise.
window.addEventListener('error', (e) => {
  if (e.message?.startsWith('ResizeObserver loop')) e.stopImmediatePropagation()
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <GlossaryProvider>
        <App />
      </GlossaryProvider>
    </ErrorBoundary>
  </StrictMode>,
)
