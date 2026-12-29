import '@fontsource/league-gothic/latin-400.css'
import '@fontsource-variable/libre-franklin'
import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './app/App'
import { takeInvitation } from './app/mcp/useCompanionBridge'
import { prefetchRoute } from './app/pages'

takeInvitation()
prefetchRoute(location.hash.slice(1))
const root = createRoot(document.getElementById('root') as HTMLElement)
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
