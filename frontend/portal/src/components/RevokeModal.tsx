import type { Peer } from '@/lib/api'

interface RevokeModalProps {
  peer: Peer
  onClose: () => void
  onConfirm: () => void
  isPending: boolean
}

export function RevokeModal({ peer, onClose, onConfirm, isPending }: RevokeModalProps) {
  return (
    <div
      style={{
        position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.65)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        zIndex: 100, backdropFilter: 'blur(4px)',
      }}
      onClick={e => { if (e.target === e.currentTarget) onClose() }}
    >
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
          width: 46, height: 46, borderRadius: 12, marginBottom: 16,
          background: 'var(--mk-red-dim)',
          border: '1px solid rgba(224,112,112,0.2)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <svg viewBox="0 0 24 24" fill="none" stroke="var(--mk-red)" strokeWidth="2" style={{ width: 20, height: 20 }}>
            <circle cx="12" cy="12" r="10"/>
            <line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/>
          </svg>
        </div>

        <div style={{ fontFamily: 'var(--mk-font-head)', fontSize: 17, fontWeight: 700, marginBottom: 8 }}>
          Remove device access?
        </div>
        <div style={{ fontSize: 13, color: 'var(--mk-muted2)', lineHeight: 1.7 }}>
          <strong style={{ color: 'var(--mk-text)', fontFamily: 'var(--mk-font-mono)' }}>{peer.vpn_ip}</strong>
          {' '}will immediately lose access to the VPN. Any active traffic will stop.
        </div>

        <div style={{
          fontFamily: 'var(--mk-font-mono)', fontSize: 11, color: 'var(--mk-muted)',
          background: 'var(--mk-surface2)', border: '1px solid var(--mk-border)',
          borderRadius: 8, padding: '10px 12px', margin: '14px 0', lineHeight: 1.7,
        }}>
          <span style={{ color: 'var(--mk-green)' }}>Note:</span> This removes the peer from the WireGuard server.
          Your device app may still show "connected" briefly — open it and disconnect manually.
        </div>

        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 20 }}>
          <button
            onClick={onClose}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 7,
              padding: '9px 16px', borderRadius: 9, fontSize: 12.5, fontWeight: 500,
              cursor: 'pointer', background: 'transparent',
              border: '1px solid var(--mk-border)', color: 'var(--mk-muted2)',
              fontFamily: 'var(--mk-font-body)',
            }}
          >
            Cancel
          </button>
          <button
            disabled={isPending}
            onClick={onConfirm}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 7,
              padding: '9px 16px', borderRadius: 9, fontSize: 12.5, fontWeight: 500,
              cursor: isPending ? 'not-allowed' : 'pointer',
              background: 'var(--mk-red-dim)',
              border: '1px solid rgba(224,112,112,0.2)',
              color: 'var(--mk-red)',
              fontFamily: 'var(--mk-font-body)',
              opacity: isPending ? 0.7 : 1,
            }}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 13, height: 13 }}>
              <circle cx="12" cy="12" r="10"/>
              <line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/>
            </svg>
            {isPending ? 'Removing…' : 'Remove Access'}
          </button>
        </div>
      </div>
    </div>
  )
}
