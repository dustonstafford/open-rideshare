import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import '@fontsource/outfit/400.css'
import '@fontsource/outfit/500.css'
import '@fontsource/outfit/600.css'
import '@fontsource/outfit/700.css'
import { operator } from '../operator.config'
import { applyBrand } from './brand/applyBrand'
import './regions/active'
import './maps/active'
import { App } from './App'
import { isNativePlatform } from './platform/native'
import { unregisterServiceWorkers } from './platform/shell'
import './styles/app.css'

applyBrand(operator)
if (isNativePlatform()) {
  void unregisterServiceWorkers()
} else {
  registerSW({ immediate: true })
}

const root = document.getElementById('root')
if (root) {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}
