import { LayoutGrid, Monitor, FileText, Activity, BarChart2, Lock, User, Settings, LogOut } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '@/hooks/useAuth'
import { supabase } from '@/lib/supabase'
import { BrandLogo } from './BrandLogo'

// ─── Shared nav definitions ───────────────────────────────────────────────────

const NAV = [
  {
    section: 'Overview',
    items: [{ icon: LayoutGrid, label: 'Overview', path: '/dashboard' }],
  },
  {
    section: 'Devices',
    items: [
      { icon: Monitor, label: 'My Devices', path: '/devices' },
      { icon: FileText, label: 'Configurations', path: '/configurations' },
    ],
  },
  {
    section: 'Analytics',
    items: [
      { icon: Activity, label: 'Live Metrics', path: '/metrics' },
      { icon: BarChart2, label: 'Pipeline View', path: '/pipeline' },
      { icon: Lock, label: 'Session Logs', path: '/sessions' },
    ],
  },
  {
    section: 'Account',
    items: [
      { icon: User, label: 'Profile', path: '/profile' },
      { icon: Settings, label: 'Settings', path: '/settings' },
    ],
  },
]

// ─── Expanded nav helpers ─────────────────────────────────────────────────────

function NavLabel({ children }: { children: React.ReactNode }) {
  return (
    <div style={{
      fontSize: 10, fontWeight: 600, letterSpacing: '0.1em', textTransform: 'uppercase' as const,
      color: 'var(--mk-muted)', padding: '0 10px', marginBottom: 6, marginTop: 16,
    }}>
      {children}
    </div>
  )
}

function NavItem({ icon, label, active, badge, onClick }: {
  icon: React.ReactNode; label: string; active?: boolean; badge?: number; onClick?: () => void
}) {
  return (
    <div onClick={onClick} style={{
      display: 'flex', alignItems: 'center', gap: 10, padding: '8px 10px',
      borderRadius: 8, fontSize: 13.5, fontWeight: active ? 500 : 400, cursor: 'pointer',
      color: active ? 'var(--mk-green)' : 'var(--mk-muted2)',
      background: active ? 'var(--mk-green-dim)' : 'transparent',
      position: 'relative' as const,
      transition: 'background 150ms ease, color 150ms ease',
    }}>
      {active && (
        <div style={{
          position: 'absolute', left: 0, top: '50%', transform: 'translateY(-50%)',
          width: 3, height: '60%', background: 'var(--mk-green)', borderRadius: '0 2px 2px 0',
        }} />
      )}
      <span style={{ opacity: active ? 1 : 0.8, display: 'flex', flexShrink: 0 }}>{icon}</span>
      {label}
      {badge !== undefined && (
        <span style={{
          marginLeft: 'auto', background: 'var(--mk-green-dim)', color: 'var(--mk-green)',
          fontFamily: 'var(--mk-font-mono)', fontSize: 10, padding: '1px 6px',
          borderRadius: 20, border: '1px solid var(--mk-border2)',
        }}>
          {badge}
        </span>
      )}
    </div>
  )
}

// ─── Collapsed icon-only button ───────────────────────────────────────────────

function IconBtn({ icon, label, active, onClick }: {
  icon: React.ReactNode; label: string; active?: boolean; onClick?: () => void
}) {
  return (
    <div
      title={label}
      onClick={onClick}
      style={{
        width: 38, height: 38, borderRadius: 9,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: active ? 'var(--mk-green-dim)' : 'transparent',
        color: active ? 'var(--mk-green)' : 'var(--mk-muted2)',
        cursor: 'pointer', position: 'relative' as const,
        transition: 'background 150ms ease, color 150ms ease',
      }}
    >
      {active && (
        <div style={{
          position: 'absolute', left: 0, top: '50%', transform: 'translateY(-50%)',
          width: 3, height: '60%', background: 'var(--mk-green)', borderRadius: '0 2px 2px 0',
        }} />
      )}
      {icon}
    </div>
  )
}

// ─── Sidebar component ────────────────────────────────────────────────────────

interface SidebarProps {
  peerCount: number
  mobile?: boolean
  collapsed?: boolean
}

function Avatar({ initials, avatarUrl, size = 30 }: { initials: string; avatarUrl?: string; size?: number }) {
  const base: React.CSSProperties = {
    width: size, height: size, borderRadius: '50%',
    border: '1px solid var(--mk-border2)',
    flexShrink: 0, overflow: 'hidden',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
  }
  if (avatarUrl) {
    return <div style={base}><img src={avatarUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /></div>
  }
  return (
    <div style={{ ...base, background: 'linear-gradient(135deg,#2a3e32,#1a2e22)', fontSize: size * 0.37, fontWeight: 600, color: 'var(--mk-green)', fontFamily: 'var(--mk-font-mono)' }}>
      {initials}
    </div>
  )
}

export function Sidebar({ peerCount, mobile, collapsed }: SidebarProps) {
  const { user } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const name: string = user?.user_metadata?.full_name ?? user?.email ?? ''
  const initials = name.split(' ').map((n: string) => n[0]).join('').toUpperCase().slice(0, 2) || '?'
  const avatarUrl: string | undefined = user?.user_metadata?.avatar_url

  const asideBase: React.CSSProperties = {
    background: 'var(--mk-surface)',
    borderRight: '1px solid var(--mk-border)',
    display: 'flex', flexDirection: 'column',
    position: 'sticky', top: 0, height: '100vh',
    overflow: 'hidden',
    transition: 'width 220ms ease',
  }

  // ── Collapsed: 60px icon rail ──────────────────────────────────────────────
  if (collapsed) {
    return (
      <aside className={mobile ? undefined : 'mk-sidebar'} style={{ ...asideBase, width: 60, alignItems: 'center' }}>
        {/* Logo — icon only */}
        <div style={{
          padding: '20px 0', borderBottom: '1px solid var(--mk-border)',
          width: '100%', display: 'flex', justifyContent: 'center',
        }}>
          <BrandLogo collapsed />
        </div>

        {/* Icon nav */}
        <nav style={{
          padding: '12px 0', flex: 1, overflowY: 'auto',
          display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, width: '100%',
        }}>
          {NAV.map((section, si) => (
            <div key={si} style={{ width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              {si > 0 && (
                <div style={{ width: 24, height: 1, background: 'var(--mk-border)', margin: '6px 0' }} />
              )}
              {section.items.map(item => (
                <IconBtn
                  key={item.label}
                  icon={<item.icon size={15} />}
                  label={item.label}
                  active={location.pathname === item.path}
                  onClick={() => navigate(item.path)}
                />
              ))}
            </div>
          ))}
        </nav>

        {/* Avatar only */}
        <div style={{
          padding: '12px 0', borderTop: '1px solid var(--mk-border)',
          width: '100%', display: 'flex', justifyContent: 'center',
        }}>
          <div title={user?.email ?? 'Sign out'} onClick={() => supabase.auth.signOut()} style={{ cursor: 'pointer' }}>
            <Avatar initials={initials} avatarUrl={avatarUrl} />
          </div>
        </div>
      </aside>
    )
  }

  // ── Expanded: full 220px sidebar ───────────────────────────────────────────
  return (
    <aside className={mobile ? undefined : 'mk-sidebar'} style={{ ...asideBase, width: 220 }}>
      {/* Logo */}
      <div style={{ padding: '24px 20px 20px', borderBottom: '1px solid var(--mk-border)' }}>
        <BrandLogo />
      </div>

      {/* Nav */}
      <nav style={{ padding: '16px 10px', flex: 1, overflowY: 'auto' }}>
        {NAV.map((section, si) => (
          <div key={si}>
            <NavLabel>{section.section}</NavLabel>
            {section.items.map(item => (
              <NavItem
                key={item.label}
                icon={<item.icon size={15} />}
                label={item.label}
                active={location.pathname === item.path}
                badge={item.label === 'My Devices' ? peerCount : undefined}
                onClick={() => navigate(item.path)}
              />
            ))}
          </div>
        ))}
      </nav>

      {/* User chip */}
      <div style={{ padding: '16px 10px', borderTop: '1px solid var(--mk-border)' }}>
        <div
          style={{
            display: 'flex', alignItems: 'center', gap: 10, padding: '8px 10px',
            borderRadius: 8, cursor: 'pointer', transition: 'background 150ms ease',
          }}
          onClick={() => supabase.auth.signOut()}
        >
          <Avatar initials={initials} avatarUrl={avatarUrl} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 12.5, fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: 'var(--mk-text)' }}>
              {user?.email ?? ''}
            </div>
            <div style={{ fontSize: 10.5, color: 'var(--mk-muted)' }}>Pro plan</div>
          </div>
          <LogOut size={13} style={{ color: 'var(--mk-muted)', flexShrink: 0 }} />
        </div>
      </div>
    </aside>
  )
}
