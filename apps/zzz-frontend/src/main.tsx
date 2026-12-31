import '@fontsource/league-gothic/latin-400.css'
import '@fontsource-variable/libre-franklin'
import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './app/App'
import { prefetchRoute } from './app/pages'

// Discard private links from experimental builds before the router sees them.
if (/^#\/mcp-(pair|preview)\//.test(location.hash))
  history.replaceState(history.state, '', '#/settings')

prefetchRoute(location.hash.slice(1))
const root = createRoot(document.getElementById('root') as HTMLElement)
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
