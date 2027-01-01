import { countryByAlpha3, flagEmoji } from '@mkguard/shared'
import type { Endpoint, Peer } from '@/lib/api'

interface ServerCardProps {
  endpoint: Endpoint | null // null = "All Servers" card
  peers: Peer[]
  selected: boolean
  onClick: () => void
}

function StatusDot({ status }: { status: string }) {
  const color = status === 'ok' ? 'var(--mk-green)' : status === 'degraded' ? 'var(--mk-amber)' : 'var(--mk-red)'
  return (
    <div style={{
      width: 7, height: 7, borderRadius: '50%', flexShrink: 0,
      background: color,
      boxShadow: status !== 'offline' ? `0 0 6px ${color}` : 'none',
      animation: status !== 'offline' ? 'mk-pulse 2s infinite' : 'none',
    }} />
  )
}

function MetaRow({ label, value, valueColor }: { label: string; value: string; valueColor?: string }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
      <span style={{ fontSize: 10, color: 'var(--mk-muted)', textTransform: 'uppercase' as const, letterSpacing: '0.06em' }}>{label}</span>
      <span style={{ fontFamily: 'var(--mk-font-mono)', fontSize: 10.5, color: valueColor ?? 'var(--mk-muted2)' }}>{value}</span>
    </div>
  )
}

export function ServerCard({ endpoint, peers, selected, onClick }: ServerCardProps) {
  const isAllServers = endpoint === null
  const country = endpoint?.country ? countryByAlpha3(endpoint.country) : undefined
  const flag = country ? flagEmoji(country.alpha2) : '🌐'
  const location = country ? `${country.name} · Vultr` : 'Showing all devices'

  const onlinePeers = peers.filter(p => p.is_online)
  const status = endpoint?.status ?? 'ok'
  const isOffline = status === 'offline'

  return (
    <div
      onClick={isOffline ? undefined : onClick}
      style={{
        background: selected
          ? 'linear-gradient(135deg,#131e18 0%,var(--mk-surface) 100%)'
          : 'var(--mk-surface)',
        border: selected
          ? '1px solid var(--mk-border2)'
          : isOffline
          ? '1px solid rgba(224,112,112,0.18)'
          : status === 'degraded'
          ? '1px solid rgba(212,169,106,0.25)'
          : '1px solid var(--mk-border)',
        borderRadius: 14,
        padding: 16,
        cursor: isOffline ? 'default' : 'pointer',
        position: 'relative' as const,
        overflow: 'hidden',
        transition: 'border-color 150ms ease, transform 150ms ease',
      }}
    >
      {/* Top green line when selected */}
      {selected && (
        <div style={{
          position: 'absolute', top: 0, left: 0, right: 0, height: 2,
          background: 'linear-gradient(90deg,transparent,var(--mk-green),transparent)',
        }} />
      )}

      {/* Header row */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
        <span style={{ fontSize: 26, lineHeight: 1 }}>{flag}</span>
        <StatusDot status={status} />
      </div>

      <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 2, color: isOffline ? 'var(--mk-muted2)' : 'var(--mk-text)' }}>
        {isAllServers ? 'All Servers' : endpoint!.name}
      </div>
      <div style={{ fontSize: 11, color: 'var(--mk-muted)', marginBottom: 10 }}>{location}</div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        {isAllServers ? (
          <>
            <MetaRow label="Devices" value={String(peers.length)} valueColor="var(--mk-green)" />
            <MetaRow label="Online" value={String(onlinePeers.length)} valueColor="var(--mk-green)" />
          </>
        ) : isOffline ? (
          <>
            <MetaRow label="Status" value="Offline" valueColor="var(--mk-red)" />
            <MetaRow label="Peers" value={String(endpoint!.peer_count)} />
          </>
        ) : (
          <>
            <MetaRow label="Peers" value={String(endpoint!.peer_count)} valueColor="var(--mk-green)" />
            <MetaRow label="Online" value={String(onlinePeers.length)} valueColor={onlinePeers.length > 0 ? 'var(--mk-green)' : 'var(--mk-muted2)'} />
          </>
        )}
      </div>

      {/* Active filter badge — always rendered to hold height */}
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 8, visibility: selected ? 'visible' : 'hidden' }}>
        <div style={{
          background: 'var(--mk-green-dim)', border: '1px solid var(--mk-border2)',
          borderRadius: 6, padding: '2px 8px',
          fontFamily: 'var(--mk-font-mono)', fontSize: 9,
          color: 'var(--mk-green)', textTransform: 'uppercase' as const, letterSpacing: '0.08em',
        }}>
          active filter
        </div>
      </div>
    </div>
  )
}
