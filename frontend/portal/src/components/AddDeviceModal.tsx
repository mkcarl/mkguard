import { useState } from 'react'
import { countryByAlpha3, flagEmoji } from '@mkguard/shared'
import type { Endpoint } from '@/lib/api'

interface AddDeviceModalProps {
  open: boolean
  onClose: () => void
  endpoints: Endpoint[]
  maxPeers: number
  peerCount: number
  onCreate: (endpointId: number, name: string) => void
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

export function AddDeviceModal({ open, onClose, endpoints, maxPeers, peerCount, onCreate, isPending }: AddDeviceModalProps) {
  const availableEndpoints = endpoints.filter(ep => ep.status !== 'offline')
  const [selectedEndpointId, setSelectedEndpointId] = useState<number | null>(availableEndpoints[0]?.id ?? null)
  const [name, setName] = useState('')

  if (!open) return null

  const atLimit = peerCount >= maxPeers
  const selectedEndpoint = endpoints.find(ep => ep.id === selectedEndpointId)
  const country = selectedEndpoint?.country ? countryByAlpha3(selectedEndpoint.country) : undefined
  const remaining = maxPeers - peerCount

  function handleSubmit() {
    if (!selectedEndpointId || isPending || atLimit) return
    onCreate(selectedEndpointId, name.trim())
  }

  return (
    <Overlay onClose={onClose}>
      <div style={{
        background: 'var(--mk-surface)',
        border: '1px solid rgba(255,255,255,0.1)',
        borderRadius: 18, padding: 28,
        width: '100%', maxWidth: 500,
        margin: 20, maxHeight: '90vh', overflowY: 'auto',
        boxShadow: '0 24px 80px rgba(0,0,0,0.6)',
        color: 'var(--mk-text)', fontFamily: 'var(--mk-font-body)',
      }}>
        <div style={{ fontFamily: 'var(--mk-font-head)', fontSize: 17, fontWeight: 700, marginBottom: 4 }}>
          Add a new device
        </div>
        <div style={{ fontSize: 12.5, color: 'var(--mk-muted2)', marginBottom: 20 }}>
          A unique WireGuard keypair and config will be generated for this device.
        </div>

        {atLimit ? (
          <div style={{
            background: 'var(--mk-surface2)', border: '1px solid var(--mk-border)',
            borderRadius: 10, padding: '16px 18px',
            fontSize: 13, color: 'var(--mk-muted2)', textAlign: 'center',
          }}>
            Device limit reached ({maxPeers}/{maxPeers}). Contact your admin to increase your quota.
          </div>
        ) : (
          <>
            {/* Capacity indicator */}
            <div style={{ fontSize: 11, color: 'var(--mk-muted)', marginBottom: 14, fontFamily: 'var(--mk-font-mono)' }}>
              <span style={{ color: 'var(--mk-green)' }}>{remaining}</span> of {maxPeers} slots remaining
            </div>

            {/* Device name */}
            <label style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase' as const, color: 'var(--mk-muted)', marginBottom: 6, display: 'block' }}>
              Device Name <span style={{ color: 'var(--mk-muted)', fontWeight: 400, textTransform: 'none' as const }}>(optional)</span>
            </label>
            <input
              type="text"
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="e.g. MacBook, iPhone, Home PC…"
              maxLength={100}
              style={{
                width: '100%', marginBottom: 16, padding: '9px 12px',
                background: 'var(--mk-surface2)', border: '1px solid var(--mk-border)',
                borderRadius: 9, fontSize: 13, color: 'var(--mk-text)',
                fontFamily: 'var(--mk-font-body)', outline: 'none', boxSizing: 'border-box' as const,
              }}
            />

            {/* Server picker */}
            <label style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase' as const, color: 'var(--mk-muted)', marginBottom: 8, display: 'block' }}>
              Server
            </label>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 14 }}>
              {endpoints.map(ep => {
                const c = ep.country ? countryByAlpha3(ep.country) : undefined
                const flag = c ? flagEmoji(c.alpha2) : '🌐'
                const isSelected = selectedEndpointId === ep.id
                const isOffline = ep.status === 'offline'
                const latencyColor = ep.status === 'ok' ? 'var(--mk-green)' : 'var(--mk-amber)'

                return (
                  <div
                    key={ep.id}
                    onClick={() => !isOffline && setSelectedEndpointId(ep.id)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 10,
                      background: isSelected ? 'var(--mk-green-dim)' : 'var(--mk-surface2)',
                      border: isSelected ? '1px solid var(--mk-border2)' : '1px solid var(--mk-border)',
                      borderRadius: 10, padding: '10px 14px',
                      cursor: isOffline ? 'not-allowed' : 'pointer',
                      opacity: isOffline ? 0.4 : 1,
                      transition: 'all 150ms ease',
                    }}
                  >
                    <span style={{ fontSize: 20, flexShrink: 0 }}>{flag}</span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 500 }}>
                        {ep.name}
                        {ep.tags.length > 0 && (
                          <span style={{ marginLeft: 6, display: 'inline-flex', gap: 4 }}>
                            {ep.tags.map(tag => (
                              <span key={tag} style={{ fontSize: 9, fontFamily: 'var(--mk-font-mono)', background: 'rgba(168,209,183,0.1)', color: 'var(--mk-green)', borderRadius: 4, padding: '1px 5px' }}>
                                {tag}
                              </span>
                            ))}
                          </span>
                        )}
                      </div>
                      <div style={{ fontFamily: 'var(--mk-font-mono)', fontSize: 10, color: 'var(--mk-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {c?.name ?? ep.country} · {ep.public_ip}:{ep.port}
                      </div>
                      {ep.description && (
                        <div style={{ fontSize: 10.5, color: 'var(--mk-muted2)', marginTop: 2 }}>{ep.description}</div>
                      )}
                    </div>
                    {ep.latency_ms != null && (
                      <span style={{ fontFamily: 'var(--mk-font-mono)', fontSize: 10.5, color: latencyColor, marginLeft: 'auto', flexShrink: 0 }}>
                        {ep.latency_ms}ms
                      </span>
                    )}
                    <div style={{ width: 7, height: 7, borderRadius: '50%', flexShrink: 0, background: isOffline ? 'var(--mk-red)' : 'var(--mk-green)', boxShadow: isOffline ? 'none' : '0 0 5px var(--mk-green)' }} />
                    <div style={{
                      width: 16, height: 16, borderRadius: '50%', flexShrink: 0,
                      border: isSelected ? 'none' : '1.5px solid var(--mk-border)',
                      background: isSelected ? 'var(--mk-green)' : 'transparent',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                    }}>
                      {isSelected && <div style={{ width: 5, height: 5, borderRadius: '50%', background: '#0B0E14' }} />}
                    </div>
                  </div>
                )
              })}
            </div>

            {/* Config preview */}
            {selectedEndpoint && (
              <div style={{
                background: '#080B10', border: '1px solid var(--mk-border)',
                borderRadius: 9, padding: '12px 14px',
                fontFamily: 'var(--mk-font-mono)', fontSize: 10.5, lineHeight: 1.8,
                color: 'var(--mk-muted2)', marginBottom: 18,
                whiteSpace: 'pre',
              }}>
                <span style={{ color: 'var(--mk-amber)', fontWeight: 600 }}>[Interface]</span>{'\n'}
                <span style={{ color: 'var(--mk-green)' }}>PrivateKey</span>
                {' = '}
                <span style={{ color: 'var(--mk-muted)' }}>← generated on save</span>{'\n'}
                <span style={{ color: 'var(--mk-green)' }}>Address</span>
                {' = '}
                <span style={{ color: 'var(--mk-text)' }}>— / 24</span>{'\n\n'}
                <span style={{ color: 'var(--mk-amber)', fontWeight: 600 }}>[Peer]</span>
                {' '}
                <span style={{ color: 'var(--mk-muted)' }}># {selectedEndpoint.name} · {country?.name ?? selectedEndpoint.country} {country ? flagEmoji(country.alpha2) : ''}</span>{'\n'}
                <span style={{ color: 'var(--mk-green)' }}>Endpoint</span>
                {' = '}
                <span style={{ color: 'var(--mk-text)' }}>{selectedEndpoint.public_ip}:{selectedEndpoint.port}</span>{'\n'}
                <span style={{ color: 'var(--mk-green)' }}>AllowedIPs</span>
                {' = '}
                <span style={{ color: 'var(--mk-text)' }}>0.0.0.0/0</span>
              </div>
            )}
          </>
        )}

        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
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
          {!atLimit && (
            <button
              disabled={!selectedEndpointId || isPending}
              onClick={handleSubmit}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 7,
                padding: '9px 16px', borderRadius: 9, fontSize: 12.5, fontWeight: 500,
                cursor: isPending ? 'not-allowed' : 'pointer',
                background: 'var(--mk-green)', color: '#0B0E14',
                border: 'none', fontFamily: 'var(--mk-font-body)',
                opacity: (!selectedEndpointId || isPending) ? 0.7 : 1,
              }}
            >
              {isPending ? 'Generating…' : 'Generate & Download'}
            </button>
          )}
        </div>
      </div>
    </Overlay>
  )
}
