import { Link } from 'react-router-dom'
import { LogOut } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/hooks/useAuth'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'

export function Navbar() {
  const { user } = useAuth()

  const name: string = user?.user_metadata?.full_name ?? user?.email ?? ''
  const avatarUrl: string | undefined = user?.user_metadata?.avatar_url
  const initials = name
    .split(' ')
    .map((n: string) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2) || '?'

  return (
    <header className="bg-background/80 sticky top-0 z-10 border-b backdrop-blur-sm">
      <div className="mx-auto flex h-14 max-w-4xl items-center justify-between px-4 sm:px-6">
        <Link to="/" style={{ display: 'flex', alignItems: 'center', gap: 8, textDecoration: 'none' }}>
          <img src="/logo.svg" alt="mkguard" style={{ width: 24, height: 24 }} />
          <span style={{ fontFamily: 'var(--mk-font-head)', fontSize: 15, fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--mk-green)' }}>
            mkguard
          </span>
        </Link>
        <div className="flex items-center gap-2 sm:gap-3">
          <span className="text-muted-foreground hidden max-w-[140px] truncate text-sm sm:block">
            {name}
          </span>
          <Avatar size="sm">
            {avatarUrl && <AvatarImage src={avatarUrl} alt={name} />}
            <AvatarFallback>{initials}</AvatarFallback>
          </Avatar>
          <Button
            variant="ghost"
            size="sm"
            className="text-muted-foreground gap-1.5"
            onClick={() => supabase.auth.signOut()}
          >
            <LogOut className="size-4" />
            <span className="hidden sm:inline">Sign out</span>
          </Button>
        </div>
      </div>
    </header>
  )
}
