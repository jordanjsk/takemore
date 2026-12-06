import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './styles/legacy.css'
import App from './App.tsx'
import { CartProvider } from './hooks/useCart'
import { ShopSettingsProvider } from './hooks/useShopSettings'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ShopSettingsProvider>
      <CartProvider>
        <App />
      </CartProvider>
    </ShopSettingsProvider>
  </StrictMode>,
)
