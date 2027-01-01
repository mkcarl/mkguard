import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from 'sonner'
import './index.css'
import App from './App.tsx'

const queryClient = new QueryClient()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
      <Toaster
        theme="dark"
        toastOptions={{
          style: {
            background: 'var(--mk-surface2)',
            border: '1px solid var(--mk-border)',
            color: 'var(--mk-text)',
            fontFamily: 'var(--mk-font-body)',
            fontSize: 13,
            borderRadius: 10,
            boxShadow: '0 8px 32px rgba(0,0,0,0.4)',
          },
          classNames: {
            success: 'toast-success',
            error: 'toast-error',
          },
        }}
      />
    </QueryClientProvider>
  </StrictMode>,
)
