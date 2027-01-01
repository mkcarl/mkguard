import { supabase } from '@/lib/supabase'

export interface Endpoint {
  id: number
  name: string
  country: string
  public_ip: string
  port: number
  server_public_key: string
  subnet: string
  tags: string[]
  description: string
  created_at: string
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
}

export interface PeerWithPrivateKey extends Peer {
  private_key: string
}

export interface Profile {
  id: string
  username: string
  avatar_url: string
  is_admin: boolean
  max_peers: number
  monthly_quota_gb: number | null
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
  endpoints: {
    list: () => request<Endpoint[]>('/admin/endpoints'),
    create: (body: Omit<Endpoint, 'id' | 'created_at'>) =>
      request<Endpoint>('/admin/endpoints', { method: 'POST', body: JSON.stringify(body) }),
    update: (id: number, body: Partial<Omit<Endpoint, 'id' | 'created_at'>>) =>
      request<Endpoint>(`/admin/endpoints/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
    delete: (id: number) =>
      request<void>(`/admin/endpoints/${id}`, { method: 'DELETE' }),
  },
  peers: {
    list: () => request<Peer[]>('/admin/peers'),
    create: (body: { user_id: string; vpn_endpoint_id: number; name?: string }) =>
      request<PeerWithPrivateKey>('/admin/peers', { method: 'POST', body: JSON.stringify(body) }),
    delete: (id: number) =>
      request<void>(`/admin/peers/${id}`, { method: 'DELETE' }),
    setStatus: (id: number, status: 'active' | 'inactive') =>
      request<Peer>(`/admin/peers/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  },
  profiles: {
    list: () => request<Profile[]>('/admin/profiles'),
    get: (id: string) => request<Profile>(`/admin/profiles/${id}`),
    update: (id: string, body: { is_admin?: boolean; max_peers?: number; monthly_quota_gb?: number | null }) =>
      request<Profile>(`/admin/profiles/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  },
}
