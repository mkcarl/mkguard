import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Server, Shield, MessageCircle, AlertTriangle, ChevronDown } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { Button } from '@/components/ui/button'
import { BrandLogo } from '@/components/BrandLogo'

// ─── Data ────────────────────────────────────────────────────────────────────

const expectations = [
  {
    icon: Server,
    title: 'Single node',
    body: 'Only one server location is currently supported. More may be added in future.',
  },
  {
    icon: Shield,
    title: 'What we collect',
    body: 'Some usage data is collected for operational monitoring. Raw traffic content is never inspected or stored.',
  },
  {
    icon: MessageCircle,
    title: 'Access by request',
    body: 'Slots are admin-provisioned. Contact the admin to request access or add more devices.',
  },
  {
    icon: AlertTriangle,
    title: 'Limitations',
    body: 'Not suitable for Netflix, streaming, or geo-unblocking. Bandwidth and latency are best-effort — no SLA. Casual browsing only.',
  },
]

const techStack = [
  { name: 'WireGuard', label: 'Industry-standard VPN protocol' },
  { name: 'Go', label: 'High-performance backend' },
  { name: 'gRPC', label: 'Real-time agent communication' },
  { name: 'PostgreSQL / Supabase', label: 'Enterprise-grade auth & database' },
  { name: 'ClickHouse', label: 'Analytical metrics storage' },
  { name: 'Linux tc', label: 'Kernel-level traffic shaping' },
]

const faqs: { q: string; a: React.ReactNode }[] = [
  {
    q: 'How do I get access?',
    a: 'Access is admin-provisioned. Contact the admin to request a slot. Once your account is created you can sign in and add devices from the dashboard.',
  },
  {
    q: 'What devices are supported?',
    a: 'Any device that runs the official WireGuard client — Windows, macOS, Linux, iOS, and Android are all supported.',
  },
  {
    q: 'Is my traffic encrypted?',
    a: 'Yes. WireGuard uses modern cryptography (ChaCha20, Poly1305, Curve25519) end-to-end. Your private key is generated in your browser and never stored on our servers.',
  },
  {
    q: 'How do I set up the WireGuard app?',
    a: 'Download the official WireGuard app for your platform, then follow the in-app tutorial after signing in. You can download a ready-to-import config file directly from your device card.',
  },
  {
    q: 'Do I need to install anything, or is it browser-based?',
    a: 'The portal itself is browser-based — no plugin or agent needed. You do need the official WireGuard app installed on each device you want to connect through the VPN.',
  },
  {
    q: 'How do I import an existing WireGuard config?',
    a: 'mkguard manages its own peer configs; it does not import external configs. Each device you add gets a fresh config generated for it. Download it from the dashboard and import it into the WireGuard app as you normally would.',
  },
  {
    q: 'Why can\'t I "disconnect" a device — only revoke it?',
    a: 'WireGuard is stateless — there is no persistent session to disconnect. A peer is either authorised (has a valid public key on the server) or it is not. Revoking a device removes its key from the server, which is the only meaningful way to cut access.',
  },
  {
    q: 'Can I reconnect a revoked device later?',
    a: 'Not with the same config — once a device is revoked its keys are gone. You can add the device again from the dashboard, which generates a new config. You will need to re-import that config into the WireGuard app.',
  },
  {
    q: 'Who can see my traffic data?',
    a: 'Only the admin has access to usage data, which is used for operational monitoring. Raw traffic content is never inspected or stored.',
  },
]

// ─── Component ───────────────────────────────────────────────────────────────

export function LandingPage() {
  const { user, loading } = useAuth()
  const [openFaq, setOpenFaq] = useState<number | null>(null)
  const [imgError, setImgError] = useState(false)

  const bg: React.CSSProperties = { background: 'var(--mk-bg)', color: 'var(--mk-text)', fontFamily: 'var(--mk-font-body)' }
  const surface: React.CSSProperties = { background: 'var(--mk-surface)', border: '1px solid var(--mk-border)' }
  const muted: React.CSSProperties = { color: 'var(--mk-muted)' }

  return (
    <div style={{ ...bg, display: 'flex', flexDirection: 'column', minHeight: '100svh' }}>

      {/* ── Navbar ── */}
      <header style={{ borderBottom: '1px solid var(--mk-border)', background: 'var(--mk-bg)' }}>
        <div style={{ maxWidth: 1080, margin: '0 auto', padding: '0 24px', height: 56, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <BrandLogo />
          {!loading && (
            user ? (
              <Button asChild size="sm">
                <Link to="/dashboard">Dashboard</Link>
              </Button>
            ) : (
              <Button asChild size="sm">
                <Link to="/login">Sign In</Link>
              </Button>
            )
          )}
        </div>
      </header>

      {/* ── Hero ── */}
      <section style={{ padding: '96px 24px 80px', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        {/* Badge */}
        <span style={{
          display: 'inline-block',
          marginBottom: 20,
          padding: '4px 14px',
          borderRadius: 999,
          border: '1px solid var(--mk-border2)',
          background: 'var(--mk-green-dim)',
          color: 'var(--mk-green)',
          fontSize: 12,
          fontWeight: 600,
          letterSpacing: '0.06em',
          textTransform: 'uppercase',
          fontFamily: 'var(--mk-font-mono)',
        }}>
          Early Access
        </span>

        <h1 style={{
          fontFamily: 'var(--mk-font-head)',
          fontWeight: 800,
          fontSize: 'clamp(2rem, 5vw, 3.5rem)',
          lineHeight: 1.1,
          letterSpacing: '-0.03em',
          maxWidth: 640,
          marginBottom: 20,
        }}>
          Your personal WireGuard VPN,{' '}
          <span style={{ color: 'var(--mk-green)' }}>managed for you.</span>
        </h1>

        <p style={{ ...muted, fontSize: 18, maxWidth: 480, lineHeight: 1.6, marginBottom: 36 }}>
          Secure, lightweight — uses the official WireGuard client you already trust.
        </p>

        {!loading && (
          user ? (
            <Button asChild size="lg" style={{ padding: '0 36px' }}>
              <Link to="/dashboard">Go to Dashboard →</Link>
            </Button>
          ) : (
            <Button asChild size="lg" style={{ padding: '0 36px' }}>
              <Link to="/login">Get Started →</Link>
            </Button>
          )
        )}

        {/* Trust row */}
        <div style={{ marginTop: 32, display: 'flex', gap: 24, flexWrap: 'wrap', justifyContent: 'center' }}>
          {['Single server', 'Private keys never stored', 'Any device'].map(t => (
            <span key={t} style={{ ...muted, fontSize: 13, display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ width: 4, height: 4, borderRadius: '50%', background: 'var(--mk-green)', display: 'inline-block' }} />
              {t}
            </span>
          ))}
        </div>
      </section>

      {/* ── Product Screenshot ── */}
      <section style={{ padding: '0 24px 80px', display: 'flex', justifyContent: 'center' }}>
        <div style={{ position: 'relative', maxWidth: 860, width: '100%' }}>
          {/* Glow backdrop */}
          <div style={{
            position: 'absolute',
            inset: '-32px',
            background: 'radial-gradient(ellipse at center, var(--mk-green-glow) 0%, transparent 70%)',
            pointerEvents: 'none',
            zIndex: 0,
          }} />

          {/* Browser frame */}
          <div style={{ ...surface, borderRadius: 12, overflow: 'hidden', position: 'relative', zIndex: 1 }}>
            {/* Chrome bar */}
            <div style={{ background: 'var(--mk-surface2)', borderBottom: '1px solid var(--mk-border)', padding: '10px 14px', display: 'flex', alignItems: 'center', gap: 10 }}>
              {/* Traffic lights */}
              <div style={{ display: 'flex', gap: 6 }}>
                {['var(--mk-red)', 'var(--mk-amber)', 'var(--mk-green)'].map((c, i) => (
                  <div key={i} style={{ width: 12, height: 12, borderRadius: '50%', background: c, opacity: 0.7 }} />
                ))}
              </div>
              {/* URL bar */}
              <div style={{
                flex: 1,
                background: 'var(--mk-surface3)',
                border: '1px solid var(--mk-border)',
                borderRadius: 6,
                padding: '4px 12px',
                fontSize: 12,
                color: 'var(--mk-muted2)',
                fontFamily: 'var(--mk-font-mono)',
                textAlign: 'center',
              }}>
                app.mkguard.example.com
              </div>
            </div>

            {/* Screenshot or placeholder */}
            {imgError ? (
              <div style={{
                height: 420,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                background: 'var(--mk-surface2)',
                gap: 12,
              }}>
                <div style={{ ...muted, fontSize: 13, fontFamily: 'var(--mk-font-mono)' }}>
                  dashboard-preview.png
                </div>
                <div style={{ color: 'var(--mk-muted)', fontSize: 12, opacity: 0.6 }}>
                  Drop a screenshot at{' '}
                  <code style={{ fontFamily: 'var(--mk-font-mono)', color: 'var(--mk-green)' }}>
                    frontend/portal/public/dashboard-preview.png
                  </code>
                </div>
              </div>
            ) : (
              <img
                src="/dashboard-preview.png"
                alt="mkguard portal dashboard"
                onError={() => setImgError(true)}
                style={{ width: '100%', display: 'block' }}
              />
            )}
          </div>
        </div>
      </section>

      {/* ── What to Expect ── */}
      <section style={{ padding: '64px 24px', borderTop: '1px solid var(--mk-border)' }}>
        <div style={{ maxWidth: 860, margin: '0 auto' }}>
          <p style={{ ...muted, fontSize: 12, fontWeight: 600, letterSpacing: '0.1em', textTransform: 'uppercase', textAlign: 'center', marginBottom: 8, fontFamily: 'var(--mk-font-mono)' }}>
            Honest expectations
          </p>
          <h2 style={{ fontFamily: 'var(--mk-font-head)', fontWeight: 700, fontSize: 'clamp(1.4rem, 3vw, 2rem)', textAlign: 'center', marginBottom: 40 }}>
            What to Expect
          </h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 16 }}>
            {expectations.map(({ icon: Icon, title, body }) => (
              <div key={title} style={{ ...surface, borderRadius: 10, padding: '20px 24px', display: 'flex', gap: 16 }}>
                <div style={{
                  flexShrink: 0,
                  width: 36,
                  height: 36,
                  borderRadius: 8,
                  background: 'var(--mk-green-dim)',
                  border: '1px solid var(--mk-border2)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                  <Icon size={16} color="var(--mk-green)" />
                </div>
                <div>
                  <p style={{ fontWeight: 600, marginBottom: 6, fontSize: 14 }}>{title}</p>
                  <p style={{ ...muted, fontSize: 13, lineHeight: 1.6 }}>{body}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Technology Stack ── */}
      <section style={{ padding: '64px 24px', borderTop: '1px solid var(--mk-border)' }}>
        <div style={{ maxWidth: 860, margin: '0 auto' }}>
          <p style={{ ...muted, fontSize: 12, fontWeight: 600, letterSpacing: '0.1em', textTransform: 'uppercase', textAlign: 'center', marginBottom: 8, fontFamily: 'var(--mk-font-mono)' }}>
            Infrastructure
          </p>
          <h2 style={{ fontFamily: 'var(--mk-font-head)', fontWeight: 700, fontSize: 'clamp(1.4rem, 3vw, 2rem)', textAlign: 'center', marginBottom: 12 }}>
            Built on industry-standard infrastructure
          </h2>
          <p style={{ ...muted, textAlign: 'center', fontSize: 13, marginBottom: 36 }}>
            The same tools used at scale by teams at Cloudflare, Tailscale, and beyond.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'center' }}>
            {techStack.map(({ name, label }) => (
              <div key={name} style={{
                ...surface,
                borderRadius: 8,
                padding: '10px 16px',
                display: 'flex',
                flexDirection: 'column',
                gap: 2,
              }}>
                <span style={{ fontWeight: 600, fontSize: 13, fontFamily: 'var(--mk-font-mono)', color: 'var(--mk-green)' }}>
                  {name}
                </span>
                <span style={{ ...muted, fontSize: 11 }}>{label}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── FAQ ── */}
      <section style={{ padding: '64px 24px', borderTop: '1px solid var(--mk-border)' }}>
        <div style={{ maxWidth: 640, margin: '0 auto' }}>
          <p style={{ ...muted, fontSize: 12, fontWeight: 600, letterSpacing: '0.1em', textTransform: 'uppercase', textAlign: 'center', marginBottom: 8, fontFamily: 'var(--mk-font-mono)' }}>
            FAQs
          </p>
          <h2 style={{ fontFamily: 'var(--mk-font-head)', fontWeight: 700, fontSize: 'clamp(1.4rem, 3vw, 2rem)', textAlign: 'center', marginBottom: 40 }}>
            Frequently Asked Questions
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {faqs.map(({ q, a }, i) => {
              const isOpen = openFaq === i
              return (
                <div key={i} style={{ ...surface, borderRadius: 8, overflow: 'hidden' }}>
                  <button
                    onClick={() => setOpenFaq(isOpen ? null : i)}
                    style={{
                      width: '100%',
                      background: 'transparent',
                      border: 'none',
                      cursor: 'pointer',
                      padding: '16px 20px',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      color: 'var(--mk-text)',
                      fontFamily: 'var(--mk-font-body)',
                      fontSize: 14,
                      fontWeight: 500,
                      textAlign: 'left',
                    }}
                  >
                    {q}
                    <ChevronDown
                      size={16}
                      color="var(--mk-muted)"
                      style={{ flexShrink: 0, transition: 'transform 0.2s', transform: isOpen ? 'rotate(180deg)' : 'none' }}
                    />
                  </button>
                  {isOpen && (
                    <div style={{ padding: '0 20px 16px', ...muted, fontSize: 13, lineHeight: 1.6 }}>
                      {a}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      </section>

      {/* ── Footer ── */}
      <footer style={{ borderTop: '1px solid var(--mk-border)', marginTop: 'auto' }}>
        <div style={{ maxWidth: 1080, margin: '0 auto', padding: '0 24px', height: 48, display: 'flex', alignItems: 'center' }}>
          <p style={{ ...muted, fontSize: 12 }}>© 2026 mkguard</p>
        </div>
      </footer>
    </div>
  )
}
