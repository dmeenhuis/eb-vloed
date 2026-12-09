import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from '@eb-en-vloed/app'
import './index.css'
import { webPlatform } from './platform'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App platform={webPlatform} />
  </StrictMode>,
)
