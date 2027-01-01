import type { Peer } from '@/lib/api'

interface RotateKeysModalProps {
  peer: Peer
  onClose: () => void
  onConfirm: () => void
  isPending: boolean
}

function Overlay({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <div
      style={{
        position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.65)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        zIndex: 100, backdropFilter: 'blur(4px)',
      }}
      onClick={e => { if (e.target === e.currentTarget) onClose() }}
    >
      {children}
    </div>
  )
}

export function RotateKeysModal({ peer, onClose, onConfirm, isPending }: RotateKeysModalProps) {
  return (
    <Overlay onClose={onClose}>
      <div style={{
        background: 'var(--mk-surface)',
        border: '1px solid rgba(255,255,255,0.1)',
        borderRadius: 18, padding: 28,
        width: '100%', maxWidth: 440, margin: 20,
        boxShadow: '0 24px 80px rgba(0,0,0,0.6)',
        color: 'var(--mk-text)', fontFamily: 'var(--mk-font-body)',
      }}>
        {/* Icon */}
        <div style={{
          width: 44, height: 44, borderRadius: 12, marginBottom: 16,
          background: 'rgba(255,180,50,0.08)', border: '1px solid rgba(255,180,50,0.2)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <svg viewBox="0 0 24 24" fill="none" stroke="var(--mk-amber)" strokeWidth="2" style={{ width: 20, height: 20 }}>
            <path d="M1 4v6h6"/><path d="M23 20v-6h-6"/>
            <path d="M20.49 9A9 9 0 0 0 5.64 5.64L1 10m22 4-4.64 4.36A9 9 0 0 1 3.51 15"/>
          </svg>
        </div>

        <div style={{ fontFamily: 'var(--mk-font-head)', fontSize: 17, fontWeight: 700, marginBottom: 6 }}>
          Rotate keys for "{peer.name || peer.vpn_ip}"?
        </div>

        <div style={{ fontSize: 13, color: 'var(--mk-muted2)', lineHeight: 1.6, marginBottom: 10 }}>
          This will generate a new keypair for this device. The existing connection will be terminated immediately.
        </div>

        <div style={{
          background: 'rgba(255,180,50,0.06)', border: '1px solid rgba(255,180,50,0.18)',
          borderRadius: 9, padding: '10px 14px',
          fontSize: 12, color: 'var(--mk-amber)', lineHeight: 1.6, marginBottom: 22,
        }}>
          You will need to update your WireGuard client with the new config. The old config will stop working.
        </div>

        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button
            onClick={onClose}
            disabled={isPending}
            style={{
              padding: '9px 16px', borderRadius: 9, fontSize: 12.5, fontWeight: 500,
              cursor: 'pointer', background: 'transparent',
              border: '1px solid var(--mk-border)', color: 'var(--mk-muted2)',
              fontFamily: 'var(--mk-font-body)',
            }}
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            disabled={isPending}
            style={{
              padding: '9px 16px', borderRadius: 9, fontSize: 12.5, fontWeight: 500,
              cursor: isPending ? 'not-allowed' : 'pointer',
              background: 'var(--mk-amber)', color: '#0B0E14',
              border: 'none', fontFamily: 'var(--mk-font-body)',
              opacity: isPending ? 0.7 : 1,
            }}
          >
            {isPending ? 'Rotating…' : 'Rotate Keys'}
          </button>
        </div>
      </div>
    </Overlay>
  )
}
