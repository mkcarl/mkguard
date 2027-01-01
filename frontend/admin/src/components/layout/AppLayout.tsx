import { useState } from 'react'
import { NavLink, Outlet, Navigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Network, Users, Server, LogOut } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { supabase } from '@/lib/supabase'
import { api } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { cn } from '@/lib/utils'

const navItems = [
  { to: '/endpoints', label: 'Endpoints', icon: Server },
  { to: '/peers', label: 'Peers', icon: Network },
  { to: '/profiles', label: 'Profiles', icon: Users },
]

export function AppLayout() {
  const { user, loading } = useAuth()
  const [signingOut, setSigningOut] = useState(false)

  async function signOut() {
    setSigningOut(true)
    await supabase.auth.signOut()
    setSigningOut(false)
  }

  const { data: profile, isLoading: profileLoading, isError } = useQuery({
    queryKey: ['adminMe', user?.id],
    queryFn: () => api.profiles.get(user!.id),
    enabled: !!user,
    retry: false,
  })

  if (loading || (user && profileLoading)) return null
  if (!user) return <Navigate to="/login" replace />
  if (isError || (profile && !profile.is_admin)) {
    return (
      <div className="flex min-h-svh flex-col items-center justify-center gap-4">
        <p className="text-sm font-medium">Access denied. Your account is not authorised to access this dashboard.</p>
        <Button variant="outline" size="sm" onClick={signOut} disabled={signingOut}>
          {signingOut ? 'Signing out…' : 'Sign out'}
        </Button>
      </div>
    )
  }

  return (
    <div className="flex min-h-svh">
      <aside className="flex w-56 flex-col border-r bg-sidebar text-sidebar-foreground">
        <div className="px-4 py-5">
          <span className="text-sm font-semibold tracking-tight">mkguard admin</span>
        </div>
        <Separator />
        <nav className="flex flex-col gap-1 px-2 py-3">
          {navItems.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-2 rounded-md px-3 py-2 text-sm transition-colors',
                  isActive
                    ? 'bg-sidebar-primary text-sidebar-primary-foreground font-medium'
                    : 'hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
                )
              }
            >
              <Icon className="h-4 w-4" />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto px-2 py-3">
          <Separator className="mb-3" />
          <Button
            variant="ghost"
            size="sm"
            className="w-full justify-start gap-2 text-sm"
            onClick={signOut}
            disabled={signingOut}
          >
            <LogOut className="h-4 w-4" />
            {signingOut ? 'Signing out…' : 'Sign out'}
          </Button>
        </div>
      </aside>
      <div className="flex flex-1 flex-col">
        <header className="flex h-12 items-center justify-end gap-3 border-b px-4">
          {profile?.avatar_url && (
            <img src={profile.avatar_url} alt="" className="h-7 w-7 rounded-full" />
          )}
          <span className="text-sm">{profile?.username}</span>
        </header>
        <main className="flex-1 overflow-auto p-6">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
