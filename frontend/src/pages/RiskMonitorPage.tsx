import React, { useMemo, useState } from 'react'
import { generateBrokers, generateTraders, generateRiskSummaries } from '../data/mockData'
import { useLiveQuotes } from '../api/angelone/useMarketData'
import { formatCurrency, formatPct, riskScoreColor, riskScoreLabel } from '../utils/format'
import { MarketDataService } from '../api/angelone/MarketDataService'
import type { RiskSummary } from '../types'

export default function RiskMonitorPage() {
  const brokers = useMemo(() => generateBrokers(), [])
  const traders = useMemo(() => generateTraders(brokers), [brokers])
  const riskSummaries = useMemo(() => generateRiskSummaries(traders), [traders])
  const [filter, setFilter] = useState<'all' | 'critical' | 'high' | 'medium'>('all')
  const [sortBy, setSortBy] = useState<'risk_score' | 'daily_pnl' | 'gross_exposure' | 'margin_utilization_pct'>('risk_score')

  const { quotes } = useLiveQuotes(MarketDataService.DEFAULT_SYMBOLS.slice(0, 5), 5000)

  const filtered = riskSummaries
    .filter(r => {
      if (filter === 'all') return true
      return r.risk_level === filter
    })
    .sort((a, b) => {
      if (sortBy === 'daily_pnl') return a.daily_pnl - b.daily_pnl
      return (b as any)[sortBy] - (a as any)[sortBy]
    })

  const criticalCount = riskSummaries.filter(r => r.risk_level === 'critical').length
  const highCount = riskSummaries.filter(r => r.risk_level === 'high').length

  return (
    <div className="page-content space-y-4">
      {/* Summary strip */}
      <div className="grid grid-cols-4 gap-3">
        <div className="metric-card">
          <div className="metric-label">Critical Risk</div>
          <div className="metric-value text-danger">{criticalCount}</div>
          <div className="text-2xs text-surface-500 mt-0.5">traders — risk score ≥ 76</div>
        </div>
        <div className="metric-card">
          <div className="metric-label">High Risk</div>
          <div className="metric-value text-warning">{highCount}</div>
          <div className="text-2xs text-surface-500 mt-0.5">traders — risk score 51-75</div>
        </div>
        <div className="metric-card">
          <div className="metric-label">Avg Risk Score</div>
          <div className="metric-value">
            {(riskSummaries.reduce((s, r) => s + r.risk_score, 0) / riskSummaries.length).toFixed(1)}
          </div>
          <div className="text-2xs text-surface-500 mt-0.5">across all traders</div>
        </div>
        <div className="metric-card">
          <div className="metric-label">Total Gross Exposure</div>
          <div className="metric-value">
            {formatCurrency(riskSummaries.reduce((s, r) => s + r.gross_exposure, 0))}
          </div>
        </div>
      </div>

      {/* Live Quotes Strip */}
      {quotes.length > 0 && (
        <div className="panel">
          <div className="panel-header">
            <span className="panel-title">Live Market Quotes</span>
            <div className="flex items-center gap-1.5">
              <div className="live-dot" />
              <span className="text-2xs text-surface-500">Angel One SmartAPI</span>
            </div>
          </div>
          <div className="flex divide-x divide-surface-600 overflow-x-auto">
            {quotes.map(q => (
              <div key={q.symbol} className="flex-shrink-0 px-4 py-2.5 min-w-[140px]">
                <div className="text-xs font-semibold text-surface-200">{q.symbol}</div>
                <div className="text-lg font-mono font-semibold text-surface-100 tabular-nums">
                  ₹{q.ltp.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </div>
                <div className={`text-xs font-mono ${q.changePct >= 0 ? 'text-success' : 'text-danger'}`}>
                  {formatPct(q.changePct)}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filter + Sort */}
      <div className="flex items-center justify-between">
        <div className="flex gap-1">
          {([['all', 'All'], ['critical', 'Critical'], ['high', 'High'], ['medium', 'Medium']] as const).map(([val, label]) => (
            <button key={val} id={`risk-filter-${val}`} onClick={() => setFilter(val)}
              className={`btn text-xs px-3 py-1.5 ${filter === val ? 'btn-primary' : 'btn-secondary'}`}>
              {label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-2xs text-surface-500">Sort by:</span>
          <select id="risk-sort-select" value={sortBy} onChange={e => setSortBy(e.target.value as any)}
            className="form-input text-xs py-1 w-auto pr-6">
            <option value="risk_score">Risk Score</option>
            <option value="daily_pnl">Daily P&L</option>
            <option value="gross_exposure">Gross Exposure</option>
            <option value="margin_utilization_pct">Margin Utilization</option>
          </select>
        </div>
      </div>

      {/* Risk Table */}
      <div className="panel">
        <div className="panel-header">
          <span className="panel-title">Trader Risk Leaderboard</span>
          <span className="text-2xs text-surface-500">{filtered.length} traders</span>
        </div>
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>Trader</th>
                <th>Broker</th>
                <th className="sortable" onClick={() => setSortBy('risk_score')}>Risk Score ↕</th>
                <th>Risk Level</th>
                <th className="sortable" onClick={() => setSortBy('daily_pnl')}>Daily P&L ↕</th>
                <th className="sortable" onClick={() => setSortBy('gross_exposure')}>Gross Exposure ↕</th>
                <th>Net Exposure</th>
                <th className="sortable" onClick={() => setSortBy('margin_utilization_pct')}>Margin Util ↕</th>
                <th>Positions</th>
                <th>Trades (24h)</th>
                <th>Alerts</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(r => (
                <tr key={r.trader_id}>
                  <td>
                    <div>
                      <div className="text-xs font-mono text-surface-100">{r.trader_code}</div>
                      <div className="text-2xs text-surface-500">{r.full_name}</div>
                    </div>
                  </td>
                  <td className="text-2xs font-mono text-surface-400">{r.broker_code}</td>
                  <td>
                    <div className="flex items-center gap-2">
                      <div className="risk-bar w-16">
                        <div className="risk-bar-fill" style={{
                          width: `${r.risk_score}%`,
                          backgroundColor: riskScoreColor(r.risk_score)
                        }} />
                      </div>
                      <span className="text-xs font-mono tabular-nums" style={{ color: riskScoreColor(r.risk_score) }}>
                        {r.risk_score.toFixed(1)}
                      </span>
                    </div>
                  </td>
                  <td>
                    <span className="badge" style={{
                      backgroundColor: `${riskScoreColor(r.risk_score)}18`,
                      color: riskScoreColor(r.risk_score),
                      borderColor: `${riskScoreColor(r.risk_score)}40`,
                    }}>
                      {riskScoreLabel(r.risk_score)}
                    </span>
                  </td>
                  <td className={`font-mono text-xs tabular-nums ${r.daily_pnl >= 0 ? 'text-success' : 'text-danger'}`}>
                    {r.daily_pnl >= 0 ? '+' : ''}{formatCurrency(r.daily_pnl)}
                  </td>
                  <td className="font-mono text-xs">{formatCurrency(r.gross_exposure)}</td>
                  <td className={`font-mono text-xs ${r.net_exposure >= 0 ? 'text-success' : 'text-danger'}`}>
                    {formatCurrency(r.net_exposure)}
                  </td>
                  <td>
                    <div className="flex items-center gap-2">
                      <div className="risk-bar w-12">
                        <div className="risk-bar-fill" style={{
                          width: `${Math.min(r.margin_utilization_pct, 100)}%`,
                          backgroundColor: r.margin_utilization_pct > 80 ? '#da3633' : r.margin_utilization_pct > 60 ? '#d29922' : '#3fb950'
                        }} />
                      </div>
                      <span className="text-2xs font-mono">{r.margin_utilization_pct.toFixed(0)}%</span>
                    </div>
                  </td>
                  <td className="text-xs text-center">{r.open_positions}</td>
                  <td className="text-xs text-center">{r.today_trade_count}</td>
                  <td className="text-center">
                    {r.alerts_24h > 0 ? (
                      <span className="badge badge-critical">{r.alerts_24h}</span>
                    ) : (
                      <span className="text-2xs text-surface-600">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
