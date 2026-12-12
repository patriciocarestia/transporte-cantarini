import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { setUpInstall } from './app/install'
import './index.css'

setUpInstall()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
