import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/ibm-plex-sans/400.css'
import '@fontsource/ibm-plex-sans/500.css'
import '@fontsource/ibm-plex-sans/600.css'
import '@fontsource/ibm-plex-sans/400-italic.css'
import '@fontsource/ibm-plex-sans-thai-looped/400.css'
import '@fontsource/ibm-plex-sans-thai-looped/500.css'
import './index.css'
import App from './App.tsx'
import { GlossaryProvider } from './Glossary'

// MapLibre and luma.gl each watch the map canvas with a ResizeObserver. When one resizes the canvas,
// the other's callback is pushed to the next frame and Chrome reports "ResizeObserver loop completed
// with undelivered notifications" as a window error. No update is lost; the spec just defers it. The
// observers are inside the libraries, so filter this one message rather than leave it as noise.
window.addEventListener('error', (e) => {
  if (e.message?.startsWith('ResizeObserver loop')) e.stopImmediatePropagation()
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <GlossaryProvider>
      <App />
    </GlossaryProvider>
  </StrictMode>,
)
