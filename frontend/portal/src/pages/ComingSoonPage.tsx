import type { LucideIcon } from 'lucide-react'
import { PortalLayout } from '@/components/PortalLayout'

interface ComingSoonPageProps {
  title: string
  icon: LucideIcon
  description: string
  eta?: string
}

export function ComingSoonPage({ title, icon: Icon, description, eta }: ComingSoonPageProps) {
  return (
    <PortalLayout title={title} peerCount={0} onAddDevice={() => {}}>
      <div style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '60px 24px',
        gap: 24,
        animation: 'mk-fade-up 220ms ease both',
      }}>
        {/* Icon halo */}
        <div style={{ position: 'relative' }}>
          <div style={{
            width: 80, height: 80,
            borderRadius: 20,
            background: 'var(--mk-green-dim)',
            border: '1px solid var(--mk-border2)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <Icon size={32} color="var(--mk-green)" strokeWidth={1.5} />
          </div>
          {/* Pulsing ring */}
          <div style={{
            position: 'absolute', inset: -8,
            borderRadius: 28,
            border: '1px solid var(--mk-border2)',
            opacity: 0.5,
          }} />
          <div style={{
            position: 'absolute', inset: -16,
            borderRadius: 36,
            border: '1px solid var(--mk-border)',
            opacity: 0.25,
          }} />
        </div>

        {/* Text */}
        <div style={{ textAlign: 'center', maxWidth: 380 }}>
          <div style={{
            fontFamily: 'var(--mk-font-head)',
            fontSize: 22, fontWeight: 800,
            letterSpacing: '-0.02em',
            color: 'var(--mk-text)',
            marginBottom: 8,
          }}>
            {title}
          </div>
          <div style={{
            fontSize: 13.5,
            color: 'var(--mk-muted)',
            lineHeight: 1.7,
          }}>
            {description}
          </div>
        </div>

        {/* ETA badge */}
        {eta && (
          <div style={{
            display: 'inline-flex', alignItems: 'center', gap: 6,
            padding: '6px 14px',
            borderRadius: 20,
            background: 'var(--mk-surface)',
            border: '1px solid var(--mk-border)',
            fontFamily: 'var(--mk-font-mono)',
            fontSize: 11,
            color: 'var(--mk-muted2)',
          }}>
            <span style={{
              width: 6, height: 6, borderRadius: '50%',
              background: 'var(--mk-amber)',
              animation: 'mk-pulse 1.5s infinite',
              display: 'inline-block',
            }} />
            {eta}
          </div>
        )}

        {/* Decorative grid lines */}
        <div style={{
          position: 'absolute', inset: 0, pointerEvents: 'none',
          backgroundImage: `
            linear-gradient(var(--mk-border) 1px, transparent 1px),
            linear-gradient(90deg, var(--mk-border) 1px, transparent 1px)
          `,
          backgroundSize: '48px 48px',
          opacity: 0.15,
          zIndex: -1,
        }} />
      </div>
    </PortalLayout>
  )
}
