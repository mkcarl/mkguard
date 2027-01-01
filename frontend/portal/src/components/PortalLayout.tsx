import { useState, useEffect } from 'react'
import { Menu, X, BookOpen } from 'lucide-react'
import { Sidebar } from './Sidebar'
import { TutorialModal } from './TutorialModal'

interface PortalLayoutProps {
  children: React.ReactNode
  title: string
  peerCount: number
  onAddDevice: () => void
}

export function PortalLayout({ children, title, peerCount, onAddDevice: _onAddDevice }: PortalLayoutProps) {
  const [collapsed, setCollapsed] = useState(false)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [tutorialOpen, setTutorialOpen] = useState(false)
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(max-width: 860px)').matches
  )

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 860px)')
    const handler = (e: MediaQueryListEvent) => {
      setIsMobile(e.matches)
      if (!e.matches) setMobileNavOpen(false)
    }
    mq.addEventListener('change', handler)
    return () => mq.removeEventListener('change', handler)
  }, [])

  function handleMenuToggle() {
    if (isMobile) {
      setMobileNavOpen(o => !o)
    } else {
      setCollapsed(c => !c)
    }
  }

  const sidebarWidth = collapsed ? 60 : 220

  return (
    <div
      className="mk-shell"
      style={{
        gridTemplateColumns: `${sidebarWidth}px 1fr`,
        transition: 'grid-template-columns 220ms ease',
        background: 'var(--mk-bg)',
        color: 'var(--mk-text)',
        fontFamily: 'var(--mk-font-body)',
        fontSize: 14,
        lineHeight: 1.6,
      }}
    >
      {/* Desktop sidebar */}
      <Sidebar peerCount={peerCount} collapsed={collapsed} />

      {/* Modal */}
      {tutorialOpen && <TutorialModal onClose={() => setTutorialOpen(false)} />}

      {/* Mobile sidebar overlay */}
      {isMobile && (
        <div
          style={{
            position: 'fixed', inset: 0, zIndex: 50,
            pointerEvents: mobileNavOpen ? 'auto' : 'none',
            background: mobileNavOpen ? 'rgba(0,0,0,0.7)' : 'rgba(0,0,0,0)',
            backdropFilter: mobileNavOpen ? 'blur(4px)' : 'blur(0px)',
            transition: 'background 250ms ease, backdrop-filter 250ms ease',
          }}
          onClick={() => setMobileNavOpen(false)}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{
              position: 'absolute', top: 0, left: 0, bottom: 0, width: 260,
              boxShadow: '4px 0 24px rgba(0,0,0,0.5)',
              transform: mobileNavOpen ? 'translateX(0)' : 'translateX(-100%)',
              transition: 'transform 280ms cubic-bezier(0.4, 0, 0.2, 1)',
            }}
          >
            <Sidebar peerCount={peerCount} mobile />
          </div>
          <button
            onClick={() => setMobileNavOpen(false)}
            style={{
              position: 'absolute', top: 12, right: 12,
              width: 36, height: 36, borderRadius: 8,
              background: 'var(--mk-surface2)', border: '1px solid var(--mk-border)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              cursor: 'pointer', color: 'var(--mk-muted2)',
              opacity: mobileNavOpen ? 1 : 0,
              transition: 'opacity 200ms ease',
            }}
          >
            <X size={16} />
          </button>
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh', minWidth: 0, overflow: 'hidden' }}>
        {/* Topbar */}
        <header
          className="mk-topbar"
          style={{
            background: 'var(--mk-bg2)',
            borderBottom: '1px solid var(--mk-border)',
            height: 56,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            position: 'sticky',
            top: 0,
            zIndex: 10,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button
              onClick={handleMenuToggle}
              style={{
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                width: 34, height: 34, borderRadius: 8,
                background: 'var(--mk-surface)', border: '1px solid var(--mk-border)',
                cursor: 'pointer', color: 'var(--mk-muted2)', flexShrink: 0,
                transition: 'background 150ms ease, color 150ms ease',
              }}
            >
              <Menu size={16} />
            </button>
            <span style={{ fontFamily: 'var(--mk-font-head)', fontSize: 16, fontWeight: 700, letterSpacing: '-0.01em' }}>
              {title}
            </span>
          </div>

          <button
            onClick={() => setTutorialOpen(true)}
            style={{
              display: 'flex', alignItems: 'center', gap: 6,
              padding: '0 12px', height: 34, borderRadius: 8,
              background: 'var(--mk-surface)', border: '1px solid var(--mk-border)',
              cursor: 'pointer', color: 'var(--mk-muted2)', fontSize: 13,
              transition: 'background 150ms ease, color 150ms ease',
            }}
          >
            <BookOpen size={14} />
            <span>How to Connect</span>
          </button>
        </header>

        {/* Main content */}
        <main
          className="mk-main"
          style={{ display: 'flex', flexDirection: 'column', overflowY: 'auto' }}
        >
          {children}
        </main>
      </div>
    </div>
  )
}
