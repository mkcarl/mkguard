import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '@/hooks/useAuth'
import { supabase } from '@/lib/supabase'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

export function LoginPage() {
  const { user, loading } = useAuth()
  const [isPending, setIsPending] = useState(false)

  if (loading) return null
  if (user) return <Navigate to="/" replace />

  async function signInWithGoogle() {
    setIsPending(true)
    await supabase.auth.signInWithOAuth({ provider: 'google' })
    setIsPending(false)
  }

  return (
    <div className="flex min-h-svh items-center justify-center">
      <Card className="w-80">
        <CardHeader>
          <CardTitle className="text-center text-lg">mkguard admin</CardTitle>
        </CardHeader>
        <CardContent>
          <Button className="w-full" onClick={signInWithGoogle} disabled={isPending}>
            {isPending ? 'Redirecting…' : 'Sign in with Google'}
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
