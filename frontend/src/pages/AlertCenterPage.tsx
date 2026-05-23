import React, { useMemo, useState, useEffect } from 'react'
import { generateBrokers, generateTraders, generateAlerts } from '../data/mockData'
import { useWebSocket } from '../context/WebSocketContext'
import { formatRelativeTime } from '../utils/format'
import type { Alert } from '../types'

export default function AlertCenterPage() {
  const brokers = useMemo(() => generateBrokers(), [])
  const traders = useMemo(() => generateTraders(brokers), [brokers])
  const [alerts, setAlerts] = useState<Alert[]>(() => generateAlerts(traders))
  const { lastAlert } = useWebSocket()
  const [statusFilter, setStatusFilter] = useState<string>('open')
  const [severityFilter, setSeverityFilter] = useState<string>('all')

  useEffect(() => {
    if (lastAlert?.id) {
      setAlerts(prev => [lastAlert as Alert, ...prev].slice(0, 300))
    }
  }, [lastAlert])

  const filtered = alerts.filter(a => {
    if (statusFilter !== 'all' && a.status !== statusFilter) return false
    if (severityFilter !== 'all' && a.severity !== severityFilter) return false
    return true
  })

  const acknowledge = (id: string) => {
    setAlerts(prev => prev.map(a => a.id === id ? { ...a, status: 'acknowledged', acknowledged_at: new Date().toISOString() } : a))
  }

  const resolve = (id: string) => {
    setAlerts(prev => prev.map(a => a.id === id ? { ...a, status: 'resolved', resolved_at: new Date().toISOString() } : a))
  }

  return (
    <div className="page-content space-y-4">
      <div className="grid grid-cols-4 gap-3">
        {[
          { label: 'Open Critical', value: alerts.filter(a => a.status === 'open' && a.severity === 'critical').length, accent: 'text-danger' },
          { label: 'Open Medium', value: alerts.filter(a => a.status === 'open' && a.severity === 'medium').length, accent: 'text-warning' },
          { label: 'Open Low', value: alerts.filter(a => a.status === 'open' && a.severity === 'low').length, accent: 'text-success' },
          { label: 'Resolved Today', value: alerts.filter(a => a.status === 'resolved').length, accent: 'text-surface-300' },
        ].map(kpi => (
          <div key={kpi.label} className="metric-card">
            <div className="metric-label">{kpi.label}</div>
            <div className={`metric-value ${kpi.accent}`}>{kpi.value}</div>
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between">
        <div className="flex gap-1">
          {[['open', 'Open'], ['acknowledged', 'Acknowledged'], ['resolved', 'Resolved'], ['all', 'All']].map(([v, l]) => (
            <button key={v} id={`alert-status-${v}`} onClick={() => setStatusFilter(v)}
              className={`btn text-xs px-3 py-1 ${statusFilter === v ? 'btn-primary' : 'btn-secondary'}`}>{l}</button>
          ))}
        </div>
        <div className="flex gap-1">
          {[['all', 'All'], ['critical', 'Critical'], ['medium', 'Medium'], ['low', 'Low']].map(([v, l]) => (
            <button key={v} id={`alert-sev-${v}`} onClick={() => setSeverityFilter(v)}
              className={`btn text-xs px-3 py-1 ${severityFilter === v ? 'btn-primary' : 'btn-secondary'}`}>{l}</button>
          ))}
        </div>
      </div>

      <div className="panel">
        <div className="panel-header">
          <span className="panel-title">Alerts</span>
          <span className="text-2xs text-surface-500">{filtered.length} results</span>
        </div>
        <div>
          {filtered.slice(0, 50).map(alert => (
            <div key={alert.id} className={`alert-item alert-item-${alert.severity}`}>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-0.5">
                  <span className={`badge badge-${alert.severity}`}>{alert.severity}</span>
                  <span className="text-2xs text-surface-500 font-mono">{alert.category}</span>
                  <span className="text-2xs text-surface-600">·</span>
                  <span className="text-2xs text-surface-500">{formatRelativeTime(alert.triggered_at)}</span>
                </div>
                <div className="text-xs font-medium text-surface-100 mb-0.5">{alert.title}</div>
                <div className="text-2xs text-surface-500">{alert.description}</div>
                <div className="flex items-center gap-3 mt-1">
                  {alert.broker_code && <span className="text-2xs text-surface-600 font-mono">{alert.broker_code}</span>}
                  {alert.trader_code && <span className="text-2xs text-surface-600 font-mono">{alert.trader_code}</span>}
                  <span className="text-2xs text-surface-600">{alert.source_service}</span>
                </div>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                <span className={`status-${alert.status === 'open' ? 'open' : alert.status === 'acknowledged' ? 'acked' : 'resolved'}`}>
                  {alert.status}
                </span>
                {alert.status === 'open' && (
                  <button id={`ack-alert-${alert.id}`} onClick={() => acknowledge(alert.id)}
                    className="btn-secondary text-2xs px-2 py-1">Ack</button>
                )}
                {alert.status === 'acknowledged' && (
                  <button id={`resolve-alert-${alert.id}`} onClick={() => resolve(alert.id)}
                    className="btn text-2xs px-2 py-1 bg-success/10 border-success/30 text-success hover:bg-success/20">Resolve</button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
