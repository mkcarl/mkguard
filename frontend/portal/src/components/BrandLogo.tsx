import { Link } from 'react-router-dom'

interface BrandLogoProps {
  collapsed?: boolean
}

export function BrandLogo({ collapsed }: BrandLogoProps) {
  if (collapsed) {
    return (
      <Link to="/" style={{ display: 'flex', textDecoration: 'none', userSelect: 'none' }}>
        <img src="/logo.svg" alt="mkguard" style={{ width: 28, height: 28 }} />
      </Link>
    )
  }

  return (
    <Link to="/" style={{ display: 'flex', alignItems: 'center', gap: 10, textDecoration: 'none', userSelect: 'none' }}>
      <img src="/logo.svg" alt="mkguard" style={{ width: 28, height: 28, flexShrink: 0 }} />
      <span style={{
        fontFamily: 'var(--mk-font-head)', fontWeight: 800, fontSize: 17,
        letterSpacing: '-0.02em', color: 'var(--mk-green)', userSelect: 'none',
      }}>
        mkguard
      </span>
    </Link>
  )
}
