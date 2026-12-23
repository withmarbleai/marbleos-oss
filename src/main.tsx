import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { ErrorBoundary } from './components/error-boundary'
import { copySelectionAsPlainText } from '../shared/plain-text-copy.js'

document.addEventListener('copy', (event) => {
  copySelectionAsPlainText(event, window.getSelection()?.toString() ?? '')
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)
