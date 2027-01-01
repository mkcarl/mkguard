import { supabase } from '@/lib/supabase'

export interface Endpoint {
  id: number
  name: string
  country: string
  public_ip: string
  port: number
  tags: string[]
  description: string
  latency_ms: number | null
  peer_count: number
  status: string // "ok" | "degraded" | "offline"
}

export interface Peer {
  id: number
  user_id: string
  vpn_endpoint_id: number
  name: string
  vpn_ip: string
  public_key: string
  preshared_key: string
  status: string
  created_at: string
  is_online: boolean
  last_handshake_text: string
  rx_bytes_text: string
  tx_bytes_text: string
}

export interface CreatePeerResult extends Peer {
  private_key: string
  config: string
}

export interface ProfileData {
  id: string
  username: string
  avatar_url: string
  is_admin: boolean
  max_peers: number
  monthly_quota_gb: number | null
}

export interface PeerConfigResponse {
  config: string
}

export interface Session {
  device_name: string
  server_name: string
  flag: string
  duration: string
  data_used: string
  is_online: boolean
}

export interface AnalyticsSession {
  peer_id: string
  device_name: string
  endpoint_name: string
  country: string
  started_at: string
  ended_at: string
  duration_s: number
  total_bytes: number
  is_online: boolean
}

export interface MonthlyUsage {
  month: string
  rx_bytes: number
  tx_bytes: number
  quota_bytes: number | null
}

export interface TimeseriesPoint {
  ts: string
  rx_bytes: number
  tx_bytes: number
}

export interface TimeseriesData {
  from: string
  to: string
  points: TimeseriesPoint[]
  summary: {
    rx_bytes: number
    tx_bytes: number
    peak_rx_bytes_per_bucket: number
    peak_ts: string
  }
}

export interface DeviceUsage {
  peer_id: string
  rx_bytes: number
  tx_bytes: number
}

export interface DeviceStatus {
  peer_id: string
  is_online: boolean
  last_handshake: string
}

const API_URL = (import.meta.env.VITE_API_URL as string | undefined) ?? 'http://localhost:8080'

async function authHeaders(): Promise<HeadersInit> {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = await authHeaders()
  const res = await fetch(`${API_URL}${path}`, { ...init, headers: { ...headers, ...init?.headers } })
  if (!res.ok) {
    const text = await res.text()
    throw new Error(text || res.statusText)
  }
  if (res.status === 204) return undefined as T
  return res.json() as Promise<T>
}

export const api = {
  profile: {
    sync: () => request<ProfileData>('/portal/profile/sync', { method: 'POST' }),
  },
  endpoints: {
    list: () => request<Endpoint[]>('/portal/endpoints'),
  },
  peers: {
    list: () => request<Peer[]>('/portal/peers'),
    create: (body: { vpn_endpoint_id: number; name: string }) =>
      request<CreatePeerResult>('/portal/peers', { method: 'POST', body: JSON.stringify(body) }),
    remove: (id: number) => request<void>(`/portal/peers/${id}`, { method: 'DELETE' }),
    rotate: (id: number) => request<CreatePeerResult>(`/portal/peers/${id}/rotate`, { method: 'POST' }),
    getConfig: (id: number) => request<PeerConfigResponse>(`/portal/peers/${id}/config`),
  },
  sessions: {
    list: () => request<Session[]>('/portal/sessions'),
  },
  analytics: {
    deviceUsage: () => request<DeviceUsage[]>('/portal/analytics/usage/devices'),
    deviceStatus: () => request<DeviceStatus[]>('/portal/analytics/devices/status'),
    sessions: () => {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
      return request<AnalyticsSession[]>(`/portal/analytics/sessions?tz=${encodeURIComponent(tz)}`)
    },
    monthlyUsage: () => {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
      return request<MonthlyUsage>(`/portal/analytics/usage/monthly?tz=${encodeURIComponent(tz)}`)
    },
    timeseries: (params?: { from?: string; to?: string }) => {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
      const p: Record<string, string> = { tz }
      if (params?.from) p.from = params.from
      if (params?.to) p.to = params.to
      return request<TimeseriesData>(`/portal/analytics/usage/timeseries?${new URLSearchParams(p)}`)
    },
  },
}
