import React, { useEffect, useMemo, useState } from 'react'
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, PieChart, Pie, Cell
} from 'recharts'
import {
  generateBrokers, generateTraders, generateAlerts,
  generateDashboardSummary, generatePnLHistory, generateIntradayVolume
} from '../data/mockData'
import type { Alert, DashboardSummary } from '../types'
import { useWebSocket } from '../context/WebSocketContext'
import { formatCurrency, formatNumber, formatRelativeTime, severityColor, severityBg } from '../utils/format'

export default function DashboardPage() {
  const brokers = useMemo(() => generateBrokers(), [])
  const traders = useMemo(() => generateTraders(brokers), [brokers])
  const [alerts, setAlerts] = useState<Alert[]>(() => generateAlerts(traders))
  const summary = useMemo<DashboardSummary>(() => generateDashboardSummary(traders, alerts), [traders, alerts])
  const pnlHistory = useMemo(() => generatePnLHistory(30), [])
  const intradayVolume = useMemo(() => generateIntradayVolume(), [])
  const { lastAlert, recentEvents } = useWebSocket()

  // Append live alerts from WebSocket
  useEffect(() => {
    if (lastAlert && lastAlert.id) {
      setAlerts(prev => [lastAlert, ...prev].slice(0, 200))
    }
  }, [lastAlert])

  const openCritical = alerts.filter(a => a.status === 'open' && a.severity === 'critical').length
  const openMedium   = alerts.filter(a => a.status === 'open' && a.severity === 'medium').length
  const openLow      = alerts.filter(a => a.status === 'open' && a.severity === 'low').length
  const recentAlerts = alerts.slice(0, 12)

  const alertPieData = [
    { name: 'Critical', value: openCritical, color: '#da3633' },
    { name: 'Medium',   value: openMedium,   color: '#d29922' },
    { name: 'Low',      value: openLow,      color: '#3fb950' },
  ]

  return (
    <div className="page-content space-y-4">
      {/* ─── KPI Strip ──────────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-3">
        <KpiCard
          id="kpi-brokers"
          label="Active Brokers"
          value={summary.total_brokers.toString()}
          sub="registered"
          accent="neutral"
        />
        <KpiCard
          id="kpi-traders"
          label="Total Traders"
          value={summary.total_traders.toString()}
          sub={`${summary.active_traders_24h} active 24h`}
          accent="neutral"
        />
        <KpiCard
          id="kpi-trades-24h"
          label="Trades (24h)"
          value={formatNumber(summary.total_trades_last_24h)}
          sub={`${summary.flagged_trades_last_24h} flagged`}
          accent="neutral"
        />
        <KpiCard
          id="kpi-alerts-critical"
          label="Critical Alerts"
          value={summary.open_alerts_critical.toString()}
          sub="open / unacked"
          accent="danger"
        />
        <KpiCard
          id="kpi-alerts-medium"
          label="Medium Alerts"
          value={summary.open_alerts_medium.toString()}
          sub="open"
          accent="warning"
        />
        <KpiCard
          id="kpi-high-risk"
          label="High-Risk Traders"
          value={summary.high_risk_traders.toString()}
          sub="score > 75"
          accent="danger"
        />
        <KpiCard
          id="kpi-system-health"
          label="System Health"
          value={`${summary.system_health_pct.toFixed(1)}%`}
          sub="all services"
          accent="success"
        />
      </div>

      {/* ─── Main Grid ──────────────────────────────────────────────────── */}
      <div className="grid grid-cols-12 gap-4">

        {/* Cumulative P&L Chart — 8 cols */}
        <div className="col-span-12 lg:col-span-8 panel">
          <div className="panel-header">
            <span className="panel-title">Portfolio P&amp;L — 30 Day</span>
            <div className="flex items-center gap-3">
              <div className="live-dot" />
              <span className="text-2xs text-surface-500">All Traders Combined</span>
            </div>
          </div>
          <div className="panel-body pt-2">
            <ResponsiveContainer width="100%" height={200}>
              <AreaChart data={pnlHistory} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
                <defs>
                  <linearGradient id="pnlGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2d5be3" stopOpacity={0.25}/>
                    <stop offset="95%" stopColor="#2d5be3" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="date" tick={{ fontSize: 10, fill: '#8b949e' }} tickLine={false} axisLine={false}
                  tickFormatter={d => d.slice(5)} interval={4} />
                <YAxis tick={{ fontSize: 10, fill: '#8b949e' }} tickLine={false} axisLine={false}
                  tickFormatter={v => `₹${(v / 1_000_000).toFixed(1)}M`} width={56} />
                <Tooltip
                  formatter={(v: number) => [formatCurrency(v), 'Cumulative P&L']}
                  labelStyle={{ color: '#8b949e', fontSize: 11 }}
                  contentStyle={{ background: '#161b22', border: '1px solid #30363d', borderRadius: 4 }}
                />
                <Area type="monotone" dataKey="cumulative" stroke="#2d5be3" strokeWidth={1.5}
                  fill="url(#pnlGrad)" dot={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Alert Distribution Pie — 4 cols */}
        <div className="col-span-12 lg:col-span-4 panel">
          <div className="panel-header">
            <span className="panel-title">Open Alert Distribution</span>
          </div>
          <div className="panel-body flex flex-col items-center">
            <ResponsiveContainer width="100%" height={140}>
              <PieChart>
                <Pie data={alertPieData} cx="50%" cy="50%" innerRadius={40} outerRadius={60}
                  dataKey="value" strokeWidth={0}>
                  {alertPieData.map((entry, index) => (
                    <Cell key={index} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{ background: '#161b22', border: '1px solid #30363d', fontSize: 12, borderRadius: 4 }}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="flex gap-4 mt-1">
              {alertPieData.map(d => (
                <div key={d.name} className="flex items-center gap-1.5">
                  <div className="w-2 h-2 rounded-full" style={{ backgroundColor: d.color }} />
                  <span className="text-2xs text-surface-400">{d.name}: <span className="text-surface-200 font-medium">{d.value}</span></span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Intraday Volume Bar Chart — 8 cols */}
        <div className="col-span-12 lg:col-span-8 panel">
          <div className="panel-header">
            <span className="panel-title">Intraday Trade Volume</span>
            <span className="text-2xs text-surface-500">Flagged overlay</span>
          </div>
          <div className="panel-body pt-2">
            <ResponsiveContainer width="100%" height={160}>
              <BarChart data={intradayVolume} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="time" tick={{ fontSize: 10, fill: '#8b949e' }} tickLine={false} axisLine={false} />
                <YAxis tick={{ fontSize: 10, fill: '#8b949e' }} tickLine={false} axisLine={false} width={30} />
                <Tooltip
                  contentStyle={{ background: '#161b22', border: '1px solid #30363d', fontSize: 12, borderRadius: 4 }}
                />
                <Bar dataKey="volume" fill="#2d5be3" opacity={0.8} radius={[2, 2, 0, 0]} name="Total" />
                <Bar dataKey="flagged" fill="#da3633" opacity={0.9} radius={[2, 2, 0, 0]} name="Flagged" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Live event stream — 4 cols */}
        <div className="col-span-12 lg:col-span-4 panel">
          <div className="panel-header">
            <span className="panel-title">Live Event Stream</span>
            <div className="flex items-center gap-1.5">
              <div className="live-dot" />
              <span className="text-2xs text-surface-500">{recentEvents.length} events</span>
            </div>
          </div>
          <div className="overflow-y-auto" style={{ maxHeight: 200 }}>
            {recentEvents.slice(0, 20).map((evt, i) => (
              <div key={i} className="flex items-start gap-2 px-3 py-2 border-b border-surface-700 hover:bg-surface-700/40">
                <div className={`w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0 ${
                  evt.type === 'alert' ? 'bg-danger' :
                  evt.type === 'risk_update' ? 'bg-warning' :
                  evt.type === 'metric' ? 'bg-primary' : 'bg-surface-500'
                }`} />
                <div>
                  <div className="text-2xs font-medium text-surface-300 uppercase">{evt.type}</div>
                  <div className="text-2xs text-surface-500">{new Date(evt.ts).toLocaleTimeString('en-IN', { hour12: false })}</div>
                </div>
              </div>
            ))}
            {recentEvents.length === 0 && (
              <div className="px-3 py-4 text-2xs text-surface-600 text-center">Waiting for events…</div>
            )}
          </div>
        </div>

        {/* Recent Alerts Table — full width */}
        <div className="col-span-12 panel">
          <div className="panel-header">
            <span className="panel-title">Recent Alerts</span>
            <span className="text-2xs text-surface-500">{alerts.filter(a => a.status === 'open').length} open</span>
          </div>
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Severity</th>
                  <th>Category</th>
                  <th className="min-w-[300px]">Title</th>
                  <th>Source</th>
                  <th>Broker</th>
                  <th>Trader</th>
                  <th>Triggered</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {recentAlerts.map(alert => (
                  <tr key={alert.id} className="table-row-enter">
                    <td>
                      <span className={`badge badge-${alert.severity}`}>
                        {alert.severity}
                      </span>
                    </td>
                    <td className="text-surface-400 text-2xs">{alert.category}</td>
                    <td className="text-xs max-w-xs">
                      <span className="line-clamp-1">{alert.title}</span>
                    </td>
                    <td className="text-2xs text-surface-500 font-mono">{alert.source_service?.replace('-service', '')}</td>
                    <td className="font-mono text-2xs">{alert.broker_code ?? '—'}</td>
                    <td className="font-mono text-2xs">{alert.trader_code ?? '—'}</td>
                    <td className="text-2xs text-surface-500">{formatRelativeTime(alert.triggered_at)}</td>
                    <td>
                      <span className={`status-${alert.status === 'open' ? 'open' : alert.status === 'acknowledged' ? 'acked' : 'resolved'}`}>
                        {alert.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  )
}

// ─── KPI Card component ───────────────────────────────────────────────────────
interface KpiCardProps {
  id: string
  label: string
  value: string
  sub?: string
  accent?: 'neutral' | 'danger' | 'warning' | 'success'
}

function KpiCard({ id, label, value, sub, accent = 'neutral' }: KpiCardProps) {
  const accentClass = {
    neutral: 'text-surface-100',
    danger: 'text-danger',
    warning: 'text-warning',
    success: 'text-success',
  }[accent]

  return (
    <div id={id} className="metric-card">
      <div className="metric-label">{label}</div>
      <div className={`metric-value mt-1 ${accentClass}`}>{value}</div>
      {sub && <div className="text-2xs text-surface-500 mt-0.5">{sub}</div>}
    </div>
  )
}
