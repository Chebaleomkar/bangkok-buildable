// The panel on the demo plot, outside the app. From app/: npx vite src/explain/demo --config vite.config.ts
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../../index.css'
import { demoFacts } from '../demoFacts'
import { ExplainPanel } from '../ExplainPanel'

const showDesigns = new URLSearchParams(location.search).has('designs')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ExplainPanel facts={demoFacts()} showDesigns={showDesigns} />
  </StrictMode>,
)
