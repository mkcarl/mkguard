import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { QRCodeSVG } from 'qrcode.react'
import { api, type CreatePeerResult, type Peer, type Endpoint, type AnalyticsSession, type TimeseriesData, type DeviceStatus } from '@/lib/api'
import { PortalLayout } from '@/components/PortalLayout'
import { ServerCard } from '@/components/ServerCard'
import { DeviceCard } from '@/components/DeviceCard'
import { AddDeviceModal } from '@/components/AddDeviceModal'
import { RevokeModal } from '@/components/RevokeModal'
import { RotateKeysModal } from '@/components/RotateKeysModal'

// ─── Config dialog ────────────────────────────────────────────────────────────

function ConfigDialog({
  open, onClose, config, showPrivateKeyWarning,
}: {
  open: boolean; onClose: () => void; config: string; showPrivateKeyWarning: boolean
}) {
  const [tab, setTab] = useState<'qr' | 'text'>(showPrivateKeyWarning ? 'qr' : 'text')

  function copy() {
    navigator.clipboard.writeText(config)
    toast.success('Copied to clipboard')
  }

  if (!open) return null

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
        width: '100%', maxWidth: 500, margin: 20,
        maxHeight: '90vh', overflowY: 'auto',
        boxShadow: '0 24px 80px rgba(0,0,0,0.6)',
        color: 'var(--mk-text)', fontFamily: 'var(--mk-font-body)',
      }}>
        <div style={{ fontFamily: 'var(--mk-font-head)', fontSize: 17, fontWeight: 700, marginBottom: 14 }}>
          WireGuard Config
        </div>

        {showPrivateKeyWarning ? (
          <div style={{
            background: 'rgba(212,169,106,0.08)', border: '1px solid rgba(212,169,106,0.3)',
            borderRadius: 9, padding: '10px 14px',
            fontSize: 12, color: 'var(--mk-amber)', marginBottom: 16, lineHeight: 1.5,
          }}>
            ⚠ Private key will not be shown again — save your config now.
          </div>
        ) : (
          <div style={{ fontSize: 12.5, color: 'var(--mk-muted2)', marginBottom: 16 }}>
            The private key is not stored. Substitute it in the config below.
          </div>
        )}

        {/* Tabs */}
        {showPrivateKeyWarning && (
          <div style={{ display: 'flex', gap: 4, marginBottom: 14, background: 'var(--mk-surface2)', borderRadius: 9, padding: 3 }}>
            {(['qr', 'text'] as const).map(t => (
              <button
                key={t}
                onClick={() => setTab(t)}
                style={{
                  flex: 1, padding: '6px 0', borderRadius: 7, fontSize: 12, fontWeight: 500,
                  cursor: 'pointer', border: 'none', fontFamily: 'var(--mk-font-body)',
                  background: tab === t ? 'var(--mk-surface3)' : 'transparent',
                  color: tab === t ? 'var(--mk-text)' : 'var(--mk-muted)',
                  transition: 'all 150ms ease',
                }}
              >
                {t === 'qr' ? 'QR Code' : 'Text'}
              </button>
            ))}
          </div>
        )}

        {tab === 'qr' && showPrivateKeyWarning && (
          <div style={{ display: 'flex', justifyContent: 'center', padding: '16px 0 20px' }}>
            <div style={{ background: '#fff', borderRadius: 14, padding: 16 }}>
              <QRCodeSVG value={config} size={210} />
            </div>
          </div>
        )}

        {tab === 'text' && (
          <pre style={{
            background: '#080B10', border: '1px solid var(--mk-border)',
            borderRadius: 9, padding: '12px 14px',
            fontFamily: 'var(--mk-font-mono)', fontSize: 11, lineHeight: 1.8,
            color: 'var(--mk-muted2)', overflowX: 'auto', whiteSpace: 'pre',
            marginBottom: 0,
          }}>{config}</pre>
        )}

        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 20 }}>
          <button
            onClick={copy}
            style={{
              padding: '9px 16px', borderRadius: 9, fontSize: 12.5, fontWeight: 500,
              cursor: 'pointer', background: 'transparent',
              border: '1px solid var(--mk-border)', color: 'var(--mk-muted2)',
              fontFamily: 'var(--mk-font-body)',
            }}
          >
            Copy
          </button>
          <button
            onClick={onClose}
            style={{
              padding: '9px 16px', borderRadius: 9, fontSize: 12.5, fontWeight: 500,
              cursor: 'pointer', background: 'var(--mk-green)', color: '#0B0E14',
              border: 'none', fontFamily: 'var(--mk-font-body)',
            }}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  )
}

// ─── Stat card ────────────────────────────────────────────────────────────────

function StatCard({
  label, value, suffix, sub, green, dotColor,
}: {
  label: string; value: string; suffix?: string; sub: string; green?: boolean; dotColor?: string
}) {
  return (
    <div style={{
      background: 'var(--mk-surface)', border: '1px solid var(--mk-border)',
      borderRadius: 12, padding: '16px 18px', transition: 'border-color 150ms ease',
    }}>
      <div style={{ fontSize: 10, fontWeight: 600, letterSpacing: '0.1em', textTransform: 'uppercase' as const, color: 'var(--mk-muted)', marginBottom: 6 }}>
        {label}
      </div>
      <div style={{ fontFamily: 'var(--mk-font-mono)', fontSize: 22, fontWeight: 600, color: green ? 'var(--mk-green)' : 'var(--mk-text)' }}>
        {value}
        {suffix && <span style={{ fontSize: 13, color: 'var(--mk-muted)' }}> {suffix}</span>}
      </div>
      <div style={{ fontSize: 11, color: 'var(--mk-muted)', marginTop: 2, fontFamily: 'var(--mk-font-mono)', display: 'flex', alignItems: 'center', gap: 5 }}>
        {dotColor && <span style={{ width: 5, height: 5, borderRadius: '50%', background: dotColor, display: 'inline-block', flexShrink: 0 }} />}
        {sub}
      </div>
    </div>
  )
}

// ─── Formatting helpers ───────────────────────────────────────────────────────

function formatBytes(bytes: number): string {
  if (bytes >= 1e9) return `${(bytes / 1e9).toFixed(2)} GB`
  if (bytes >= 1e6) return `${(bytes / 1e6).toFixed(0)} MB`
  return `${(bytes / 1e3).toFixed(0)} KB`
}

function formatRelativeTime(iso: string): string {
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000)
  if (s < 60) return `${s}s ago`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h ${m % 60}m ago`
  return `${Math.floor(h / 24)}d ago`
}

function formatDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  return `${h}h ${m.toString().padStart(2, '0')}m`
}

const COUNTRY_FLAGS: Record<string, string> = {
  Singapore: '🇸🇬', Japan: '🇯🇵', Germany: '🇩🇪', 'United States': '🇺🇸',
  'United Kingdom': '🇬🇧', Australia: '🇦🇺', France: '🇫🇷', Netherlands: '🇳🇱',
  Canada: '🇨🇦', India: '🇮🇳',
}

// ─── Session table ────────────────────────────────────────────────────────────

function SessionsTable({ sessions }: { sessions: AnalyticsSession[] }) {
  return (
    <div style={{ background: 'var(--mk-surface)', border: '1px solid var(--mk-border)', borderRadius: 14, padding: 20, transition: 'border-color 150ms ease' }}>
      <div style={{ fontSize: 10, fontWeight: 600, letterSpacing: '0.1em', textTransform: 'uppercase' as const, color: 'var(--mk-muted)', marginBottom: 14 }}>
        Recent Sessions
      </div>
      <div style={{ overflowX: 'auto' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse' as const, minWidth: 320 }}>
        <thead>
          <tr>
            {['Device', 'Server', 'Started', 'Duration', 'Data'].map(h => (
              <th key={h} style={{ textAlign: 'left' as const, fontSize: 10, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase' as const, color: 'var(--mk-muted)', paddingBottom: 8, borderBottom: '1px solid var(--mk-border)', ...(h === 'Data' ? { textAlign: 'right' as const } : {}) }}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sessions.map((s, i) => (
            <tr key={i}>
              <td style={{ padding: '9px 0', borderBottom: i < sessions.length - 1 ? '1px solid var(--mk-border)' : 'none', verticalAlign: 'middle' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, background: 'var(--mk-surface2)', border: '1px solid var(--mk-border)', borderRadius: 6, padding: '2px 8px', fontFamily: 'var(--mk-font-mono)', fontSize: 10.5, color: 'var(--mk-muted2)' }}>
                  <span style={{ width: 5, height: 5, borderRadius: '50%', background: s.is_online ? 'var(--mk-green)' : 'var(--mk-muted)', display: 'inline-block' }} />
                  {s.device_name || s.peer_id.slice(0, 8)}
                </span>
              </td>
              <td style={{ padding: '9px 0', borderBottom: i < sessions.length - 1 ? '1px solid var(--mk-border)' : 'none', verticalAlign: 'middle', fontSize: 11, color: 'var(--mk-muted2)' }}>
                {COUNTRY_FLAGS[s.country] ?? ''} {s.endpoint_name}
              </td>
              <td style={{ padding: '9px 0', borderBottom: i < sessions.length - 1 ? '1px solid var(--mk-border)' : 'none', verticalAlign: 'middle', fontFamily: 'var(--mk-font-mono)', fontSize: 11, color: 'var(--mk-muted2)' }}>
                {new Date(s.started_at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })}
              </td>
              <td style={{ padding: '9px 0', borderBottom: i < sessions.length - 1 ? '1px solid var(--mk-border)' : 'none', verticalAlign: 'middle', fontFamily: 'var(--mk-font-mono)', fontSize: 11, color: 'var(--mk-muted2)' }}>
                {formatDuration(s.duration_s)}
              </td>
              <td style={{ padding: '9px 0', borderBottom: i < sessions.length - 1 ? '1px solid var(--mk-border)' : 'none', verticalAlign: 'middle', textAlign: 'right' as const, fontFamily: 'var(--mk-font-mono)', fontSize: 11, color: 'var(--mk-muted2)' }}>
                {formatBytes(s.total_bytes)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </div>
  )
}

// ─── Bandwidth card ───────────────────────────────────────────────────────────

function BandwidthCard({ data }: { data: TimeseriesData | undefined }) {
  const points = data?.points ?? []
  const maxVal = points.length > 0 ? Math.max(...points.flatMap(p => [p.rx_bytes, p.tx_bytes]), 1) : 1
  const gap = 6
  const barW = points.length > 1
    ? `calc((100% - ${(points.length - 1) * gap}px) / ${points.length})`
    : '100%'

  return (
    <div style={{ background: 'var(--mk-surface)', border: '1px solid var(--mk-border)', borderRadius: 14, padding: 20 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
        <div style={{ fontSize: 10, fontWeight: 600, letterSpacing: '0.1em', textTransform: 'uppercase' as const, color: 'var(--mk-muted)' }}>
          Bandwidth · Last 24 h
        </div>
        <div style={{ display: 'flex', gap: 14, fontSize: 10.5, color: 'var(--mk-muted)', fontFamily: 'var(--mk-font-mono)' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <span style={{ width: 8, height: 8, borderRadius: 2, background: 'var(--mk-green)', display: 'inline-block' }} />Received
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <span style={{ width: 8, height: 8, borderRadius: 2, background: 'rgba(168,209,183,0.35)', display: 'inline-block' }} />Sent
          </span>
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'flex-end', gap: gap, height: 80 }}>
        {points.map((p, i) => (
          <div key={i} style={{ width: barW, flexShrink: 0, display: 'flex', flexDirection: 'column' as const, alignItems: 'stretch', gap: 2, height: '100%', justifyContent: 'flex-end' }}>
            <div style={{ height: `${(p.tx_bytes / maxVal) * 100}%`, background: 'var(--mk-green)', borderRadius: '3px 3px 0 0', minHeight: 2, opacity: 0.85 }} />
            <div style={{ height: `${(p.rx_bytes / maxVal) * 100}%`, background: 'rgba(168,209,183,0.35)', borderRadius: '3px 3px 0 0', minHeight: 2 }} />
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', gap, marginTop: 5 }}>
        {points.map((p, i) => (
          <div key={i} style={{ width: barW, flexShrink: 0, textAlign: 'center' as const, fontFamily: 'var(--mk-font-mono)', fontSize: 8.5, color: 'var(--mk-muted)' }}>
            {i % 3 === 0 ? new Date(p.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false }) : ''}
          </div>
        ))}
      </div>

      <div style={{ marginTop: 14, padding: '10px 12px', background: 'var(--mk-surface2)', border: '1px solid var(--mk-border)', borderRadius: 9, fontFamily: 'var(--mk-font-mono)', fontSize: 10.5, color: 'var(--mk-muted)', display: 'flex', gap: 20 }}>
        <span>Received <span style={{ color: 'var(--mk-green)' }}>{data ? formatBytes(data.summary.tx_bytes) : '—'}</span></span>
        <span>Sent <span style={{ color: 'var(--mk-text)' }}>{data ? formatBytes(data.summary.rx_bytes) : '—'}</span></span>
      </div>
    </div>
  )
}

// ─── Add device card ──────────────────────────────────────────────────────────

function AddDeviceCard({ onClick }: { onClick: () => void }) {
  const [hovered, setHovered] = useState(false)
  return (
    <div
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        background: hovered ? 'var(--mk-green-glow)' : 'transparent',
        border: `1.5px dashed ${hovered ? 'var(--mk-green)' : 'rgba(168,209,183,0.15)'}`,
        borderRadius: 16, minHeight: 200,
        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
        gap: 10, cursor: 'pointer', padding: 28, textAlign: 'center' as const,
        color: hovered ? 'var(--mk-green)' : 'var(--mk-muted)',
        transition: 'all 150ms ease',
      } as React.CSSProperties}
    >
      <div style={{
        width: 44, height: 44, borderRadius: 12,
        background: hovered ? 'var(--mk-green-dim)' : 'rgba(255,255,255,0.04)',
        border: `1px dashed ${hovered ? 'var(--mk-border2)' : 'rgba(255,255,255,0.1)'}`,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        transition: 'all 150ms ease',
      }}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 20, height: 20 }}>
          <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
        </svg>
      </div>
      <div style={{ fontSize: 13, fontWeight: 500 }}>Add new device</div>
      <div style={{ fontSize: 11, lineHeight: 1.5, opacity: 0.7 }}>
        Pick a server and a WireGuard config<br />+ keypair will be generated instantly.
      </div>
    </div>
  )
}

// ─── Dashboard page ───────────────────────────────────────────────────────────

export function DashboardPage() {
  const queryClient = useQueryClient()
  const [selectedEndpointId, setSelectedEndpointId] = useState<number | null>(null)
  const [addModalOpen, setAddModalOpen] = useState(false)
  const [confirmRevoke, setConfirmRevoke] = useState<Peer | null>(null)
  const [confirmRotate, setConfirmRotate] = useState<Peer | null>(null)
  const [configDialog, setConfigDialog] = useState<{ config: string; showPrivateKeyWarning: boolean } | null>(null)

  const { data: profile } = useQuery({ queryKey: ['profile'], queryFn: api.profile.sync })
  const { data: peers = [] } = useQuery({ queryKey: ['peers'], queryFn: api.peers.list })
  const { data: endpoints = [] } = useQuery({ queryKey: ['endpoints'], queryFn: api.endpoints.list })
  const { data: sessions = [] } = useQuery({ queryKey: ['analytics', 'sessions'], queryFn: api.analytics.sessions })
  const { data: monthlyUsage } = useQuery({ queryKey: ['analytics', 'monthly'], queryFn: api.analytics.monthlyUsage })
  const { data: timeseries } = useQuery({ queryKey: ['analytics', 'timeseries'], queryFn: () => api.analytics.timeseries() })
  const { data: deviceUsage = [] } = useQuery({ queryKey: ['analytics', 'deviceUsage'], queryFn: api.analytics.deviceUsage })
  const { data: deviceStatus = [] } = useQuery({ queryKey: ['analytics', 'deviceStatus'], queryFn: api.analytics.deviceStatus })

  const endpointMap = Object.fromEntries(endpoints.map(ep => [ep.id, ep])) as Record<number, Endpoint>
  const usageByPublicKey = Object.fromEntries(deviceUsage.map(u => [u.peer_id, u]))
  const statusByPublicKey: Record<string, DeviceStatus> = Object.fromEntries(deviceStatus.map(s => [s.peer_id, s]))

  const peersWithUsage = peers.map(p => {
    const u = usageByPublicKey[p.public_key]
    const s = statusByPublicKey[p.public_key]
    return {
      ...p,
      rx_bytes_text: u ? formatBytes(u.rx_bytes) : p.rx_bytes_text,
      tx_bytes_text: u ? formatBytes(u.tx_bytes) : p.tx_bytes_text,
      is_online: s ? s.is_online : p.is_online,
      last_handshake_text: s ? formatRelativeTime(s.last_handshake) : p.last_handshake_text,
    }
  })
  const onlinePeers = peersWithUsage.filter(p => p.is_online)
  const offlineEndpoints = endpoints.filter(ep => ep.status === 'offline')

  const filteredPeers = selectedEndpointId != null
    ? peersWithUsage.filter(p => p.vpn_endpoint_id === selectedEndpointId)
    : peersWithUsage

  const createMutation = useMutation({
    mutationFn: (vars: { vpn_endpoint_id: number; name: string }) => api.peers.create(vars),
    onSuccess: (result: CreatePeerResult) => {
      queryClient.invalidateQueries({ queryKey: ['peers'] })
      setAddModalOpen(false)
      setConfigDialog({ config: result.config, showPrivateKeyWarning: true })
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Failed to create peer')
    },
  })

  const removeMutation = useMutation({
    mutationFn: (id: number) => api.peers.remove(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['peers'] })
      toast.success('Device removed')
      setConfirmRevoke(null)
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Failed to remove peer')
      setConfirmRevoke(null)
    },
  })

  const rotateMutation = useMutation({
    mutationFn: (peer: Peer) => api.peers.rotate(peer.id),
    onSuccess: (result: CreatePeerResult) => {
      queryClient.invalidateQueries({ queryKey: ['peers'] })
      setConfirmRotate(null)
      setConfigDialog({ config: result.config, showPrivateKeyWarning: true })
    },
    onError: (err: Error) => {
      queryClient.invalidateQueries({ queryKey: ['peers'] })
      toast.error(err.message || 'Failed to rotate keys')
      setConfirmRotate(null)
    },
  })

  async function handleGetConfig(peerId: number) {
    try {
      const { config } = await api.peers.getConfig(peerId)
      setConfigDialog({ config, showPrivateKeyWarning: false })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to get config')
    }
  }

  return (
    <PortalLayout title="Overview" peerCount={peers.length} onAddDevice={() => setAddModalOpen(true)}>

      {/* Summary strip */}
      <div className="mk-summary-strip" style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 12, animation: 'mk-fade-up 200ms ease both' }}>
        <StatCard
          label="Total Devices"
          value={String(peers.length)}
          suffix={`/ ${profile?.max_peers ?? '…'}`}
          sub={profile ? `${profile.max_peers - peers.length} slot${profile.max_peers - peers.length !== 1 ? 's' : ''} remaining` : '…'}
        />
        <StatCard
          label="Online Now"
          value={String(onlinePeers.length)}
          sub={onlinePeers.map(p => p.name || p.vpn_ip).slice(0, 2).join(' · ') || 'None connected'}
          green
        />
        <StatCard
          label="This Month"
          value={monthlyUsage ? (((monthlyUsage.rx_bytes + monthlyUsage.tx_bytes) / 1e9).toFixed(2)) : '—'}
          suffix={monthlyUsage ? 'GB' : undefined}
          sub={
            monthlyUsage?.quota_bytes != null
              ? `of ${(monthlyUsage.quota_bytes / 1e9).toFixed(0)} GB quota`
              : 'unlimited quota'
          }
        />
        <StatCard
          label="Servers"
          value={String(endpoints.filter(e => e.status !== 'offline').length)}
          suffix={`/ ${endpoints.length}`}
          sub={offlineEndpoints.length > 0 ? `${offlineEndpoints[0].name} offline` : 'All online'}
          dotColor={offlineEndpoints.length > 0 ? 'var(--mk-red)' : undefined}
        />
      </div>

      {/* Servers section */}
      <div style={{ animation: 'mk-fade-up 240ms ease both' }}>
        <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 12 }}>
          <div>
            <div style={{ fontFamily: 'var(--mk-font-head)', fontSize: 15, fontWeight: 700, letterSpacing: '-0.01em' }}>Available Servers</div>
            <div style={{ fontSize: 12, color: 'var(--mk-muted)', marginTop: 1 }}>Click to filter devices by server.</div>
          </div>
        </div>
        <div className="mk-servers-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(190px,1fr))', gap: 10 }}>
          {/* "All" card */}
          <ServerCard
            endpoint={null}
            peers={peers}
            selected={selectedEndpointId === null}
            onClick={() => setSelectedEndpointId(null)}
          />
          {endpoints.map(ep => (
            <ServerCard
              key={ep.id}
              endpoint={ep}
              peers={peers.filter(p => p.vpn_endpoint_id === ep.id)}
              selected={selectedEndpointId === ep.id}
              onClick={() => setSelectedEndpointId(ep.id)}
            />
          ))}
        </div>
      </div>

      {/* Devices section */}
      <div style={{ animation: 'mk-fade-up 280ms ease both' }}>
        <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 12 }}>
          <div>
            <div style={{ fontFamily: 'var(--mk-font-head)', fontSize: 15, fontWeight: 700, letterSpacing: '-0.01em' }}>Registered Devices</div>
            <div style={{ fontSize: 12, color: 'var(--mk-muted)', marginTop: 1 }}>Each device has its own keypair.</div>
          </div>
        </div>
        <div className="mk-devices-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(300px,1fr))', gap: 14 }}>
          {filteredPeers.map(peer => (
            <DeviceCard
              key={peer.id}
              peer={peer}
              endpoint={endpointMap[peer.vpn_endpoint_id]}
              onGetConfig={handleGetConfig}
              onRotate={setConfirmRotate}
              onRevoke={setConfirmRevoke}
            />
          ))}
          <AddDeviceCard onClick={() => setAddModalOpen(true)} />
        </div>
      </div>

      {/* Bottom grid */}
      <div className="mk-bottom-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, alignItems: 'start', animation: 'mk-fade-up 360ms ease both' }}>
        <SessionsTable sessions={sessions} />
        <BandwidthCard data={timeseries} />
      </div>

      {/* Modals */}
      {addModalOpen && (
        <AddDeviceModal
          open
          onClose={() => setAddModalOpen(false)}
          endpoints={endpoints}
          maxPeers={profile?.max_peers ?? 5}
          peerCount={peers.length}
          onCreate={(endpointId, name) => createMutation.mutate({ vpn_endpoint_id: endpointId, name })}
          isPending={createMutation.isPending}
        />
      )}

      {confirmRevoke && (
        <RevokeModal
          peer={confirmRevoke}
          onClose={() => setConfirmRevoke(null)}
          onConfirm={() => removeMutation.mutate(confirmRevoke.id)}
          isPending={removeMutation.isPending}
        />
      )}

      {confirmRotate && (
        <RotateKeysModal
          peer={confirmRotate}
          onClose={() => setConfirmRotate(null)}
          onConfirm={() => rotateMutation.mutate(confirmRotate)}
          isPending={rotateMutation.isPending}
        />
      )}

      {configDialog && (
        <ConfigDialog
          open
          onClose={() => setConfigDialog(null)}
          config={configDialog.config}
          showPrivateKeyWarning={configDialog.showPrivateKeyWarning}
        />
      )}

    </PortalLayout>
  )
}
