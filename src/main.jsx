import React from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'

import './styles/tokens.css'
import './styles/global.css'
import './styles/components.css'
import './styles/pages.css'
import './styles/responsive.css'

const container = document.getElementById('root')

/* The build prerenders every route, so in production there is already
   markup here to adopt. Falls back to a plain client render when there
   is not — the dev server, for instance. */
const app = (
  <React.StrictMode>
    {/* `basename` comes from the Vite base, so the app works both at a
        domain root and under a sub-path such as a project's github.io path.
        Future flags opt in to the React Router v7 behaviours now, so the
        upgrade is a version bump rather than a behavioural change. */}
    <BrowserRouter
      basename={import.meta.env.BASE_URL.replace(/\/$/, '')}
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
    >
      <App />
    </BrowserRouter>
  </React.StrictMode>
)

if (container.hasChildNodes()) {
  hydrateRoot(container, app)
} else {
  createRoot(container).render(app)
}
