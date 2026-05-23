import React from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { useWebSocket } from '../../context/WebSocketContext'
import clsx from 'clsx'

const NAV_ITEMS = [
  {
    section: 'Overview',
    items: [
      { to: '/dashboard', label: 'Dashboard', id: 'nav-dashboard', icon: GridIcon },
      { to: '/risk-monitor', label: 'Risk Monitor', id: 'nav-risk', icon: ShieldIcon },
      { to: '/surveillance', label: 'Trade Surveillance', id: 'nav-surveillance', icon: EyeIcon },
    ],
  },
  {
    section: 'Operations',
    items: [
      { to: '/alerts', label: 'Alert Center', id: 'nav-alerts', icon: BellIcon },
      { to: '/audit-log', label: 'Audit Log', id: 'nav-audit', icon: LockIcon },
      { to: '/infrastructure', label: 'Infrastructure', id: 'nav-infra', icon: ServerIcon },
    ],
  },
  {
    section: 'Entities',
    items: [
      { to: '/traders', label: 'Traders', id: 'nav-traders', icon: UsersIcon },
      { to: '/brokers', label: 'Brokers', id: 'nav-brokers', icon: BuildingIcon },
    ],
  },
]

export default function Sidebar() {
  const { user, logout } = useAuth()
  const { isConnected, liveAlertCount } = useWebSocket()
  const navigate = useNavigate()

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  return (
    <aside className="sidebar flex flex-col">
      {/* Logo */}
      <div className="flex items-center gap-2 px-4 py-3.5 border-b border-surface-600">
        <div className="w-5 h-5 bg-primary rounded-sm flex items-center justify-center flex-shrink-0">
          <svg width="11" height="11" viewBox="0 0 14 14" fill="none">
            <path d="M2 10L5 7L8 9L12 4" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </div>
        <div>
          <div className="text-xs font-semibold text-surface-100 leading-none">RSS Platform</div>
          <div className="text-2xs text-surface-500 leading-none mt-0.5">Surveillance System</div>
        </div>
      </div>

      {/* Connection status */}
      <div className="flex items-center gap-2 px-4 py-2 border-b border-surface-700">
        <div className={clsx('w-1.5 h-1.5 rounded-full', isConnected ? 'bg-success animate-pulse' : 'bg-surface-500')} />
        <span className="text-2xs text-surface-500">
          {isConnected ? 'Live feed connected' : 'Connecting…'}
        </span>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto py-2">
        {NAV_ITEMS.map(section => (
          <div key={section.section}>
            <div className="nav-section-label">{section.section}</div>
            {section.items.map(item => (
              <NavLink
                key={item.to}
                to={item.to}
                id={item.id}
                className={({ isActive }) =>
                  clsx('nav-item mx-2', isActive && 'active')
                }
              >
                <item.icon size={14} />
                <span>{item.label}</span>
                {item.to === '/alerts' && liveAlertCount > 0 && (
                  <span className="ml-auto bg-danger text-white text-2xs font-bold px-1.5 py-0.5 rounded-full min-w-[18px] text-center">
                    {liveAlertCount > 99 ? '99+' : liveAlertCount}
                  </span>
                )}
              </NavLink>
            ))}
          </div>
        ))}

        <div className="nav-section-label">Admin</div>
        <NavLink
          to="/settings"
          id="nav-settings"
          className={({ isActive }) => clsx('nav-item mx-2', isActive && 'active')}
        >
          <CogIcon size={14} />
          <span>Settings</span>
        </NavLink>
      </nav>

      {/* User footer */}
      <div className="border-t border-surface-600 p-3">
        <div className="flex items-center gap-2 mb-2">
          <div className="w-6 h-6 rounded bg-surface-600 flex items-center justify-center flex-shrink-0">
            <span className="text-2xs font-semibold text-surface-200">
              {user?.full_name?.charAt(0) ?? 'U'}
            </span>
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-xs font-medium text-surface-200 truncate">{user?.full_name}</div>
            <div className="text-2xs text-surface-500 truncate">{user?.role?.replace(/_/g, ' ')}</div>
          </div>
        </div>
        <button
          id="logout-btn"
          onClick={handleLogout}
          className="w-full text-2xs text-surface-500 hover:text-danger transition-colors text-left px-1 py-0.5"
        >
          Sign out
        </button>
      </div>
    </aside>
  )
}

// ─── Inline SVG Icons (no external dependency) ───────────────────────────────

function GridIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3">
      <rect x="1" y="1" width="6" height="6" rx="1"/><rect x="9" y="1" width="6" height="6" rx="1"/>
      <rect x="1" y="9" width="6" height="6" rx="1"/><rect x="9" y="9" width="6" height="6" rx="1"/>
    </svg>
  )
}
function ShieldIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3">
      <path d="M8 1.5L2 4v4c0 3 2.5 5.5 6 6.5 3.5-1 6-3.5 6-6.5V4L8 1.5z"/>
    </svg>
  )
}
function EyeIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3">
      <path d="M1 8s2.5-5 7-5 7 5 7 5-2.5 5-7 5-7-5-7-5z"/>
      <circle cx="8" cy="8" r="2"/>
    </svg>
  )
}
function BellIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3">
      <path d="M6 12.5c0 1.1.9 2 2 2s2-.9 2-2"/>
      <path d="M8 2a4.5 4.5 0 0 0-4.5 4.5V9L2 10.5h12L12.5 9V6.5A4.5 4.5 0 0 0 8 2z"/>
    </svg>
  )
}
function LockIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3">
      <rect x="2" y="7" width="12" height="8" rx="1.5"/>
      <path d="M5 7V5a3 3 0 0 1 6 0v2"/>
      <circle cx="8" cy="11" r="1"/>
    </svg>
  )
}
function ServerIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3">
      <rect x="1" y="2" width="14" height="4" rx="1"/><rect x="1" y="10" width="14" height="4" rx="1"/>
      <line x1="4" y1="4" x2="4" y2="4" strokeWidth="2" strokeLinecap="round"/>
      <line x1="4" y1="12" x2="4" y2="12" strokeWidth="2" strokeLinecap="round"/>
    </svg>
  )
}
function UsersIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3">
      <circle cx="6" cy="5" r="2.5"/>
      <path d="M1 13c0-2.8 2.2-5 5-5s5 2.2 5 5"/>
      <circle cx="12" cy="4" r="2"/>
      <path d="M14.5 12c0-2-1.3-3.7-3-4.4"/>
    </svg>
  )
}
function BuildingIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3">
      <rect x="2" y="3" width="12" height="11" rx="1"/>
      <path d="M2 6h12"/><path d="M2 9h12"/>
      <path d="M6 9v5"/><path d="M10 9v5"/>
    </svg>
  )
}
function CogIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3">
      <circle cx="8" cy="8" r="2.5"/>
      <path d="M8 1v1.5M8 13.5V15M1 8h1.5M13.5 8H15M3.05 3.05l1.06 1.06M11.89 11.89l1.06 1.06M3.05 12.95l1.06-1.06M11.89 4.11l1.06-1.06"/>
    </svg>
  )
}
