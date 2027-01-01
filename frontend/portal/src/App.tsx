import { useEffect } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { Monitor, FileText, Activity, BarChart2, Lock, User, Settings } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { supabase } from '@/lib/supabase'
import { api } from '@/lib/api'
import { LandingPage } from '@/pages/LandingPage'
import { LoginPage } from '@/pages/LoginPage'
import { DashboardPage } from '@/pages/DashboardPage'
import { TutorialPage } from '@/pages/TutorialPage'
import { ComingSoonPage } from '@/pages/ComingSoonPage'

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth()
  if (loading) return null
  if (!user) return <Navigate to="/login" replace />
  return <>{children}</>
}

export default function App() {
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_IN') {
        api.profile.sync().catch(console.error)
      }
    })
    return () => subscription.unsubscribe()
  }, [])

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route
          path="/dashboard"
          element={
            <RequireAuth>
              <DashboardPage />
            </RequireAuth>
          }
        />
        <Route
          path="/tutorial"
          element={
            <RequireAuth>
              <TutorialPage />
            </RequireAuth>
          }
        />
        <Route path="/devices" element={<RequireAuth><ComingSoonPage title="My Devices" icon={Monitor} description="A dedicated view for managing your registered devices, filtering by server, and editing individual peer settings." eta="Coming soon" /></RequireAuth>} />
        <Route path="/configurations" element={<RequireAuth><ComingSoonPage title="Configurations" icon={FileText} description="Download and regenerate WireGuard config files for any of your devices at any time." eta="Coming soon" /></RequireAuth>} />
        <Route path="/metrics" element={<RequireAuth><ComingSoonPage title="Live Metrics" icon={Activity} description="Real-time bandwidth, latency, and handshake data streamed directly from the WireGuard agent." eta="Coming soon" /></RequireAuth>} />
        <Route path="/pipeline" element={<RequireAuth><ComingSoonPage title="Pipeline View" icon={BarChart2} description="Visualise the full data journey — from agent collection through dbt transforms to ClickHouse analytics." eta="Coming soon" /></RequireAuth>} />
        <Route path="/sessions" element={<RequireAuth><ComingSoonPage title="Session Logs" icon={Lock} description="Browse historical session records including device, server, duration, and data usage per connection." eta="Coming soon" /></RequireAuth>} />
        <Route path="/profile" element={<RequireAuth><ComingSoonPage title="Profile" icon={User} description="Manage your account details, display name, and authentication settings." eta="Coming soon" /></RequireAuth>} />
        <Route path="/settings" element={<RequireAuth><ComingSoonPage title="Settings" icon={Settings} description="Configure portal preferences, notification rules, and bandwidth quota thresholds." eta="Coming soon" /></RequireAuth>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
