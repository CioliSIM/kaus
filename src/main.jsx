import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
// The outermost boundary in the application. Everything else that catches
// (the chapter, Practice) sits inside App, so anything thrown by the shell,
// by Home, by the opening essay, by the map or by a failed lazy import went
// straight past all of them and left a white page. See RootBoundary.jsx.
import RootBoundary from './components/RootBoundary.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <RootBoundary>
      <App />
    </RootBoundary>
  </StrictMode>,
)
