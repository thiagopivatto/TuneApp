import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.tsx'
import { applyComfort } from './ui/comfort'
import { applyTheme } from './themes/store'
import './index.css'
import './themes/themes.css'

applyComfort()
applyTheme()

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
) 