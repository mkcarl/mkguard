import { useState } from 'react'
import { Navigate, Link } from 'react-router-dom'
import { useAuth } from '@/hooks/useAuth'
import { supabase } from '@/lib/supabase'

export function LoginPage() {
  const { user, loading } = useAuth()
  const [isPending, setIsPending] = useState(false)

  if (loading) return null
  if (user) return <Navigate to="/dashboard" replace />

  async function signInWithGoogle() {
    setIsPending(true)
    await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/dashboard` },
    })
    setIsPending(false)
  }

  return (
    <div style={{
      minHeight: '100svh',
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
      padding: '24px 16px',
      fontFamily: 'var(--mk-font-body)',
      color: 'var(--mk-text)',
    }}>
      {/* Logo mark */}
      <div style={{ marginBottom: 32, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
        <img src="/logo.svg" alt="mkguard" style={{ width: 48, height: 48 }} />
        <span style={{ fontFamily: 'var(--mk-font-head)', fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--mk-green)' }}>
          mkguard
        </span>
      </div>

      {/* Card */}
      <div style={{
        width: '100%', maxWidth: 360,
        background: 'var(--mk-surface)',
        border: '1px solid rgba(255,255,255,0.08)',
        borderRadius: 18, padding: '28px 28px 24px',
        boxShadow: '0 24px 80px rgba(0,0,0,0.4)',
      }}>
        <div style={{ fontFamily: 'var(--mk-font-head)', fontSize: 18, fontWeight: 700, marginBottom: 4 }}>
          Welcome back
        </div>
        <div style={{ fontSize: 13, color: 'var(--mk-muted2)', marginBottom: 24 }}>
          Sign in to access your VPN dashboard.
        </div>

        <button
          onClick={signInWithGoogle}
          disabled={isPending}
          style={{
            width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
            padding: '11px 16px', borderRadius: 10, fontSize: 13.5, fontWeight: 500,
            cursor: isPending ? 'not-allowed' : 'pointer',
            background: isPending ? 'rgba(168,209,183,0.5)' : 'var(--mk-green)',
            color: '#0B0E14', border: 'none',
            fontFamily: 'var(--mk-font-body)',
            transition: 'opacity 150ms ease',
            opacity: isPending ? 0.7 : 1,
          }}
        >
          {!isPending && (
            <svg viewBox="0 0 24 24" style={{ width: 16, height: 16, flexShrink: 0 }} xmlns="http://www.w3.org/2000/svg">
              <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
              <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
              <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05"/>
              <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
            </svg>
          )}
          {isPending ? 'Redirecting…' : 'Continue with Google'}
        </button>
      </div>

      <div style={{ marginTop: 24, fontSize: 11.5, color: 'var(--mk-muted)', textAlign: 'center', lineHeight: 1.6 }}>
        You're accessing an early preview — thanks for being here.
      </div>

      <Link
        to="/"
        style={{
          marginTop: 16, fontSize: 12, color: 'var(--mk-muted)',
          textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 5,
          transition: 'color 150ms ease',
        }}
        onMouseEnter={e => { (e.currentTarget as HTMLAnchorElement).style.color = 'var(--mk-text)' }}
        onMouseLeave={e => { (e.currentTarget as HTMLAnchorElement).style.color = 'var(--mk-muted)' }}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 12, height: 12 }}>
          <path d="M19 12H5M12 5l-7 7 7 7"/>
        </svg>
        Back to home
      </Link>
    </div>
  )
}
