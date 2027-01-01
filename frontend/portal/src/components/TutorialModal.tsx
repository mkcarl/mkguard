import { useState } from 'react'
import { X, Download, Smartphone, Monitor, Terminal, ExternalLink, Copy, Check } from 'lucide-react'

type Platform = 'ios' | 'android' | 'macos' | 'windows' | 'linux'

interface Step {
  title: string
  description: React.ReactNode
  link?: { label: string; url: string }
}

const PLATFORMS: { id: Platform; label: string; icon: React.ReactNode }[] = [
  { id: 'ios', label: 'iOS', icon: <Smartphone size={13} /> },
  { id: 'android', label: 'Android', icon: <Smartphone size={13} /> },
  { id: 'macos', label: 'macOS', icon: <Monitor size={13} /> },
  { id: 'windows', label: 'Windows', icon: <Monitor size={13} /> },
  { id: 'linux', label: 'Linux', icon: <Terminal size={13} /> },
]

function CodeBlock({ command }: { command: string }) {
  const [copied, setCopied] = useState(false)
  function copy() {
    navigator.clipboard.writeText(command)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }
  return (
    <div style={{
      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      marginTop: 8, padding: '8px 10px 8px 12px',
      background: 'var(--mk-surface3)', border: '1px solid var(--mk-border)',
      borderRadius: 7,
    }}>
      <code style={{
        fontFamily: 'var(--mk-font-mono)', fontSize: 12,
        color: 'var(--mk-green)', flex: 1, wordBreak: 'break-all' as const,
      }}>
        {command}
      </code>
      <button
        onClick={copy}
        title="Copy"
        style={{
          flexShrink: 0, marginLeft: 10,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          width: 26, height: 26, borderRadius: 5,
          background: copied ? 'var(--mk-green-dim)' : 'transparent',
          border: '1px solid var(--mk-border)',
          cursor: 'pointer',
          color: copied ? 'var(--mk-green)' : 'var(--mk-muted)',
          transition: 'all 150ms ease',
        }}
      >
        {copied ? <Check size={12} /> : <Copy size={12} />}
      </button>
    </div>
  )
}

const STEPS: Record<Platform, Step[]> = {
  ios: [
    {
      title: 'Install WireGuard',
      description: 'Download the WireGuard app from the App Store on your iPhone or iPad.',
      link: { label: 'WireGuard on App Store', url: 'https://apps.apple.com/app/wireguard/id1441195209' },
    },
    {
      title: 'Get your config',
      description: 'Go to My Devices, tap the QR icon on your device card, and scan it directly in the WireGuard app — or download the .conf file and share it to WireGuard.',
    },
    {
      title: 'Connect',
      description: 'In WireGuard, toggle the switch next to your tunnel to connect. You\'ll see a VPN badge appear in the iOS status bar.',
    },
  ],
  android: [
    {
      title: 'Install WireGuard',
      description: 'Install the WireGuard app from Google Play or F-Droid on your Android device.',
      link: { label: 'WireGuard on Google Play', url: 'https://play.google.com/store/apps/details?id=com.wireguard.android' },
    },
    {
      title: 'Get your config',
      description: 'Go to My Devices, tap the QR icon on your device card, and scan it in the WireGuard app — or download the .conf file and import it via the "+" button.',
    },
    {
      title: 'Connect',
      description: 'Tap the toggle next to your tunnel to connect. Accept the VPN permission prompt if shown.',
    },
  ],
  macos: [
    {
      title: 'Install WireGuard',
      description: 'Download WireGuard from the Mac App Store.',
      link: { label: 'WireGuard on Mac App Store', url: 'https://apps.apple.com/app/wireguard/id1451685025' },
    },
    {
      title: 'Get your config',
      description: 'Go to My Devices and click the QR icon on your device card. In the WireGuard app choose "Create from QR Code" and point your camera at the screen — or download the .conf file instead.',
    },
    {
      title: 'Import and connect',
      description: 'If using the .conf file: open WireGuard, click "Import tunnel(s) from file…", select the file, then toggle the tunnel on.',
    },
  ],
  windows: [
    {
      title: 'Install WireGuard',
      description: 'Download and run the official installer for Windows.',
      link: { label: 'Download WireGuard for Windows', url: 'https://www.wireguard.com/install/' },
    },
    {
      title: 'Get your config',
      description: 'Go to My Devices and click the download icon on your device card to get the .conf file. You can also open the QR code on screen and scan it with your phone if you\'d like to add it to a mobile device at the same time.',
    },
    {
      title: 'Import and connect',
      description: 'Open WireGuard, click "Import tunnel(s) from file", select your .conf, then click Activate.',
    },
  ],
  linux: [
    {
      title: 'Install WireGuard',
      description: (
        <>
          Debian/Ubuntu — or use your distro's package manager:
          <CodeBlock command="sudo apt install wireguard" />
        </>
      ),
    },
    {
      title: 'Get your config',
      description: 'Go to My Devices, click the download icon on your device card, and save the .conf file to /etc/wireguard/wg0.conf (or any name). The QR code icon is also available if you want to add the tunnel to a mobile device simultaneously.',
    },
    {
      title: 'Connect',
      description: (
        <>
          Replace wg0 with your config filename:
          <CodeBlock command="sudo wg-quick up wg0" />
          To auto-start on boot:
          <CodeBlock command="sudo systemctl enable --now wg-quick@wg0" />
        </>
      ),
    },
  ],
}

export function TutorialModal({ onClose }: { onClose: () => void }) {
  const [platform, setPlatform] = useState<Platform>('ios')
  const steps = STEPS[platform]

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed', inset: 0, zIndex: 100,
        background: 'rgba(0,0,0,0.6)',
        backdropFilter: 'blur(6px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: 16,
      }}
    >
      <div
        onClick={e => e.stopPropagation()}
        className="mk-tutorial-card"
        style={{
          background: 'var(--mk-surface)',
          border: '1px solid var(--mk-border)',
          borderRadius: 14,
          width: '100%', maxWidth: 520,
          boxShadow: '0 24px 64px rgba(0,0,0,0.5)',
          overflow: 'hidden',
        }}
      >
        {/* Header */}
        <div
          className="mk-tutorial-header"
          style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            padding: '20px 20px 16px',
            borderBottom: '1px solid var(--mk-border)',
            flexShrink: 0,
          }}
        >
          <span style={{ fontFamily: 'var(--mk-font-head)', fontSize: 16, fontWeight: 700 }}>
            How to Connect
          </span>
          <button
            onClick={onClose}
            style={{
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              width: 30, height: 30, borderRadius: 7,
              background: 'var(--mk-surface2)', border: '1px solid var(--mk-border)',
              cursor: 'pointer', color: 'var(--mk-muted2)',
            }}
          >
            <X size={14} />
          </button>
        </div>

        {/* Platform tabs */}
        <div className="mk-tutorial-tabs" style={{ flexShrink: 0 }}>
          {PLATFORMS.map(p => {
            const active = platform === p.id
            return (
              <button
                key={p.id}
                onClick={() => setPlatform(p.id)}
                style={{
                  display: 'flex', alignItems: 'center', gap: 5,
                  padding: '5px 12px', borderRadius: 20, fontSize: 12.5, fontWeight: 500,
                  cursor: 'pointer',
                  background: active ? 'var(--mk-green-dim)' : 'var(--mk-surface2)',
                  color: active ? 'var(--mk-green)' : 'var(--mk-muted2)',
                  border: active ? '1px solid var(--mk-green)' : '1px solid var(--mk-border)',
                  transition: 'all 150ms ease',
                }}
              >
                {p.icon}
                {p.label}
              </button>
            )
          })}
        </div>

        {/* Steps */}
        <div className="mk-tutorial-steps" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {steps.map((step, i) => (
            <div key={i} style={{ display: 'flex', gap: 14 }}>
              <div style={{
                flexShrink: 0,
                width: 26, height: 26, borderRadius: '50%',
                background: 'var(--mk-green-dim)',
                border: '1px solid var(--mk-border2)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontFamily: 'var(--mk-font-mono)', fontSize: 11, fontWeight: 700,
                color: 'var(--mk-green)',
                marginTop: 1,
              }}>
                {i + 1}
              </div>
              <div>
                <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--mk-text)', marginBottom: 3 }}>
                  {step.title}
                </div>
                <div style={{ fontSize: 13, color: 'var(--mk-muted2)', lineHeight: 1.6 }}>
                  {step.description}
                </div>
                {step.link && (
                  <a
                    href={step.link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      display: 'inline-flex', alignItems: 'center', gap: 4,
                      marginTop: 6, fontSize: 12, fontWeight: 500,
                      color: 'var(--mk-green)', textDecoration: 'none',
                    }}
                  >
                    <ExternalLink size={11} />
                    {step.link.label}
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Footer */}
        <div
          className="mk-tutorial-footer"
          style={{
            padding: '12px 20px 20px',
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            borderTop: '1px solid var(--mk-border)', flexShrink: 0,
          }}
        >
          <div style={{ fontSize: 11.5, color: 'var(--mk-muted)', display: 'flex', alignItems: 'center', gap: 5, minWidth: 0, overflow: 'hidden' }}>
            <Download size={12} style={{ flexShrink: 0 }} />
            <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              QR code &amp; .conf available in My Devices
            </span>
          </div>
          <button
            onClick={onClose}
            style={{
              flexShrink: 0, marginLeft: 12,
              padding: '7px 16px', borderRadius: 8, fontSize: 13, fontWeight: 600,
              background: 'var(--mk-green)', color: '#0a1a10',
              border: 'none', cursor: 'pointer', whiteSpace: 'nowrap',
            }}
          >
            Got it →
          </button>
        </div>
      </div>
    </div>
  )
}
