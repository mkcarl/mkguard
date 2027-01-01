import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AppLayout } from '@/components/layout/AppLayout'
import { LoginPage } from '@/pages/LoginPage'
import { EndpointsPage } from '@/pages/EndpointsPage'
import { PeersPage } from '@/pages/PeersPage'
import { ProfilesPage } from '@/pages/ProfilesPage'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/" element={<AppLayout />}>
          <Route index element={<Navigate to="/endpoints" replace />} />
          <Route path="endpoints" element={<EndpointsPage />} />
          <Route path="peers" element={<PeersPage />} />
          <Route path="profiles" element={<ProfilesPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
