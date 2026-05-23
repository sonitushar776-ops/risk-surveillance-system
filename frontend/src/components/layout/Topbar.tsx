import React from 'react'
import { useLocation } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { useWebSocket } from '../../context/WebSocketContext'

const PAGE_TITLES: Record<string, string> = {
  '/dashboard': 'Dashboard',
  '/risk-monitor': 'Risk Monitor',
  '/surveillance': 'Trade Surveillance',
  '/alerts': 'Alert Center',
  '/audit-log': 'Audit Log',
  '/infrastructure': 'Infrastructure Monitor',
  '/traders': 'Traders',
  '/brokers': 'Brokers',
  '/settings': 'Settings',
}

export default function Topbar() {
  const { pathname } = useLocation()
  const { user } = useAuth()
  const { isConnected, liveAlertCount } = useWebSocket()

  const now = new Date()
  const timeStr = now.toLocaleTimeString('en-IN', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' })
  const dateStr = now.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })

  return (
    <header className="topbar flex items-center px-4 gap-4">
      {/* Page title */}
      <div className="flex items-center gap-2 flex-1">
        <h1 className="text-sm font-medium text-surface-100">
          {PAGE_TITLES[pathname] ?? 'RSS Platform'}
        </h1>
        <span className="text-surface-600">·</span>
        <span className="text-xs text-surface-500">{dateStr}</span>
      </div>

      {/* Live clock */}
      <div className="font-mono text-xs text-surface-400 tabular-nums hidden sm:block">
        {timeStr}
      </div>

      {/* Connection status */}
      <div className="flex items-center gap-1.5 px-2 py-1 bg-surface-700 rounded border border-surface-600">
        <div className={isConnected ? 'live-dot' : 'w-1.5 h-1.5 rounded-full bg-surface-500'} />
        <span className="text-2xs text-surface-400">{isConnected ? 'Live' : 'Offline'}</span>
      </div>

      {/* Alert bell */}
      {liveAlertCount > 0 && (
        <div className="relative flex items-center">
          <div className="flex items-center gap-1.5 px-2 py-1 bg-danger/10 border border-danger/30 rounded">
            <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-danger">
              <path d="M6 12.5c0 1.1.9 2 2 2s2-.9 2-2"/>
              <path d="M8 2a4.5 4.5 0 0 0-4.5 4.5V9L2 10.5h12L12.5 9V6.5A4.5 4.5 0 0 0 8 2z"/>
            </svg>
            <span className="text-2xs font-semibold text-danger">{liveAlertCount} new</span>
          </div>
        </div>
      )}

      {/* User role chip */}
      <div className="flex items-center gap-2 border-l border-surface-600 pl-3">
        <div className="w-5 h-5 rounded bg-surface-600 flex items-center justify-center">
          <span className="text-2xs font-semibold text-surface-300">
            {user?.full_name?.charAt(0) ?? 'U'}
          </span>
        </div>
        <div className="hidden md:block">
          <div className="text-xs text-surface-200 leading-none">{user?.full_name}</div>
          <div className="text-2xs text-surface-500 leading-none mt-0.5 capitalize">
            {user?.role?.replace(/_/g, ' ')}
          </div>
        </div>
      </div>
    </header>
  )
}
