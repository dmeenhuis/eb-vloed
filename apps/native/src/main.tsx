import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from '@eb-en-vloed/app'
import './native.css'
import { setupNative } from './native/setup'
import { Splash } from './native/Splash'
import { nativePlatform } from './platform'

setupNative()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App platform={nativePlatform} />
    <Splash />
  </StrictMode>,
)
