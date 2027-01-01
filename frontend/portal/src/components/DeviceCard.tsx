import { Monitor, Download, RotateCcw, Ban } from 'lucide-react'
import { countryByAlpha3, flagEmoji } from '@mkguard/shared'
import type { Peer, Endpoint } from '@/lib/api'

function DeviceIcon({ isOnline }: { isOnline: boolean }) {
  const color = isOnline ? 'var(--mk-green)' : 'var(--mk-muted2)'
  // use Monitor as default — real implementation would pick icon by device type
  return <Monitor size={17} style={{ color }} />
}

function InfoCell({ label, value, green }: { label: string; value: string; green?: boolean }) {
  return (
    <div>
      <div style={{ fontSize: 10, color: 'var(--mk-muted)', textTransform: 'uppercase' as const, letterSpacing: '0.08em', marginBottom: 2 }}>{label}</div>
      <div style={{ fontFamily: 'var(--mk-font-mono)', fontSize: 12, color: green ? 'var(--mk-green)' : 'var(--mk-muted2)' }}>{value}</div>
    </div>
  )
}

function MiniBtn({ children, onClick, danger }: { children: React.ReactNode; onClick?: () => void; danger?: boolean }) {
  return (
    <button
      onClick={onClick}
      style={{
        display: 'inline-flex', alignItems: 'center', gap: 5,
        padding: '6px 11px', borderRadius: 7,
        fontSize: 11.5, fontWeight: 500, cursor: 'pointer',
        border: danger ? '1px solid transparent' : '1px solid var(--mk-border)',
        background: 'transparent',
        color: danger ? 'var(--mk-muted)' : 'var(--mk-muted2)',
        fontFamily: 'var(--mk-font-body)',
        transition: 'color 150ms ease, background 150ms ease, border-color 150ms ease',
        marginLeft: danger ? 'auto' : undefined,
      }}
      onMouseEnter={e => {
        const el = e.currentTarget
        if (danger) { el.style.color = 'var(--mk-red)' }
        else { el.style.background = 'var(--mk-surface3)'; el.style.color = 'var(--mk-text)'; el.style.borderColor = 'rgba(255,255,255,0.1)' }
      }}
      onMouseLeave={e => {
        const el = e.currentTarget
        if (danger) { el.style.color = 'var(--mk-muted)' }
        else { el.style.background = 'transparent'; el.style.color = 'var(--mk-muted2)'; el.style.borderColor = 'var(--mk-border)' }
      }}
    >
      {children}
    </button>
  )
}

interface DeviceCardProps {
  peer: Peer
  endpoint?: Endpoint
  onGetConfig: (id: number) => void
  onRotate: (peer: Peer) => void
  onRevoke: (peer: Peer) => void
}

export function DeviceCard({ peer, endpoint, onGetConfig, onRotate, onRevoke }: DeviceCardProps) {
  const { is_online, name, vpn_ip, last_handshake_text, rx_bytes_text, tx_bytes_text } = peer
  const country = endpoint?.country ? countryByAlpha3(endpoint.country) : undefined
  const flag = country ? flagEmoji(country.alpha2) : '🌐'
  const countryName = country?.name ?? endpoint?.country ?? 'Unknown'

  return (
    <div style={{
      background: 'var(--mk-surface)',
      border: `1px solid var(--mk-border)`,
      borderTop: is_online ? '2px solid rgba(168,209,183,0.4)' : '2px solid rgba(255,255,255,0.06)',
      borderRadius: 16,
      overflow: 'hidden',
      position: 'relative' as const,
      transition: 'border-color 150ms ease, box-shadow 150ms ease',
    }}>
      {/* Online glow */}
      {is_online && (
        <div style={{
          position: 'absolute', top: 0, left: 0, right: 0, height: 60,
          background: 'radial-gradient(ellipse at 50% -10%,rgba(168,209,183,0.06) 0%,transparent 70%)',
          pointerEvents: 'none',
        }} />
      )}

      {/* Top row */}
      <div style={{ padding: '16px 16px 12px', display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
        <div style={{
          width: 38, height: 38, borderRadius: 10, flexShrink: 0,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: is_online ? 'var(--mk-green-dim)' : 'var(--mk-surface2)',
          border: `1px solid ${is_online ? 'var(--mk-border2)' : 'var(--mk-border)'}`,
        }}>
          <DeviceIcon isOnline={is_online} />
        </div>

        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 13.5, fontWeight: 600, marginBottom: 2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {name || vpn_ip}
          </div>
          <div style={{ fontFamily: 'var(--mk-font-mono)', fontSize: 11, color: 'var(--mk-muted)' }}>{name ? vpn_ip : 'WireGuard peer'}</div>
        </div>

        {/* Status pill */}
        <div style={{
          display: 'inline-flex', alignItems: 'center', gap: 5,
          padding: '4px 10px', borderRadius: 20,
          fontSize: 11, fontFamily: 'var(--mk-font-mono)', flexShrink: 0,
          background: is_online ? 'var(--mk-green-dim)' : 'rgba(255,255,255,0.04)',
          border: is_online ? '1px solid var(--mk-border2)' : '1px solid var(--mk-border)',
          color: is_online ? 'var(--mk-green)' : 'var(--mk-muted)',
        }}>
          <div style={{
            width: 6, height: 6, borderRadius: '50%',
            background: is_online ? 'var(--mk-green)' : 'var(--mk-muted)',
            boxShadow: is_online ? '0 0 5px var(--mk-green)' : 'none',
            animation: is_online ? 'mk-pulse 2s infinite' : 'none',
          }} />
          {is_online ? 'Online' : 'Offline'}
        </div>
      </div>

      {/* Info grid */}
      <div style={{ padding: '0 16px 12px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        <InfoCell label="Tunnel IP" value={vpn_ip} green={is_online} />
        <InfoCell label="Last Handshake" value={last_handshake_text} />
        <InfoCell label="↓ Received" value={tx_bytes_text} />
        <InfoCell label="↑ Sent" value={rx_bytes_text} />

        {/* Server tag */}
        {endpoint && (
          <div
            style={{
              gridColumn: 'span 2',
              display: 'flex', alignItems: 'center', gap: 8,
              background: 'var(--mk-surface2)', border: '1px solid var(--mk-border)',
              borderRadius: 8, padding: '8px 10px', cursor: 'pointer',
              transition: 'border-color 150ms ease',
            }}
            onMouseEnter={e => { e.currentTarget.style.borderColor = 'rgba(168,209,183,0.25)' }}
            onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--mk-border)' }}
          >
            <span style={{ fontSize: 17, lineHeight: 1, flexShrink: 0 }}>{flag}</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 11.5, fontWeight: 500, color: 'var(--mk-text)' }}>{endpoint.name}</div>
              <div style={{ fontSize: 10, color: 'var(--mk-muted)', fontFamily: 'var(--mk-font-mono)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {countryName} · Vultr
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Footer actions */}
      <div style={{
        padding: '10px 16px', background: 'var(--mk-surface2)',
        borderTop: '1px solid var(--mk-border)',
        display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' as const,
      }}>
        <MiniBtn onClick={() => onGetConfig(peer.id)}>
          <Download size={12} />.conf
        </MiniBtn>
        <MiniBtn onClick={() => onRotate(peer)}>
          <RotateCcw size={12} />Rotate Keys
        </MiniBtn>
        <MiniBtn danger onClick={() => onRevoke(peer)}>
          <Ban size={12} />Remove Access
        </MiniBtn>
      </div>
    </div>
  )
}
