import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { OperatorApp, previewFromLocation } from './App'
import '@fontsource/outfit/400.css'
import '@fontsource/outfit/600.css'
import '@fontsource/outfit/700.css'
import './styles.css'

const root = document.getElementById('root')
const preview = previewFromLocation(window.location.search, import.meta.env.VITE_DEMO === 'true')
if (root) createRoot(root).render(<StrictMode><OperatorApp preview={preview} /></StrictMode>)
