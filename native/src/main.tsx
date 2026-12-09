import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './native.css'
import App from '@web/App'
import { setupNative } from './native/setup'
import { Splash } from './native/Splash'

setupNative()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
    <Splash />
  </StrictMode>,
)
