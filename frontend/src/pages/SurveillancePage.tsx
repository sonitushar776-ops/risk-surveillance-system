import React, { useMemo, useState } from 'react'
import { generateBrokers, generateTraders, generateSuspiciousActivities } from '../data/mockData'
import type { SuspiciousActivity } from '../types'
import { formatRelativeTime, formatCurrency } from '../utils/format'

const PATTERN_LABELS: Record<string, string> = {
  wash_trading: 'Wash Trading', pump_and_dump: 'Pump & Dump',
  spoofing: 'Spoofing', abnormal_volume: 'Abnormal Volume',
  circular_trading: 'Circular Trading', layering: 'Layering',
  momentum_ignition: 'Momentum Ignition', insider_pattern: 'Insider Pattern',
}

export default function SurveillancePage() {
  const brokers = useMemo(() => generateBrokers(), [])
  const traders = useMemo(() => generateTraders(brokers), [brokers])
  const activities = useMemo(() => generateSuspiciousActivities(traders), [traders])
  const [filter, setFilter] = useState('all')

  const filtered = filter === 'all' ? activities : activities.filter(a => a.pattern === filter)

  return (
    <div className="page-content space-y-4">
      <div className="grid grid-cols-4 gap-3">
        {[
          { label: 'Total Detections', value: activities.length, accent: 'neutral' },
          { label: 'High Confidence (>80%)', value: activities.filter(a => a.confidence_score > 0.8).length, accent: 'danger' },
          { label: 'False Positives', value: activities.filter(a => a.is_false_positive).length, accent: 'neutral' },
          { label: 'Wash Trading', value: activities.filter(a => a.pattern === 'wash_trading').length, accent: 'warning' },
        ].map(kpi => (
          <div key={kpi.label} className="metric-card">
            <div className="metric-label">{kpi.label}</div>
            <div className={metric-value }>{kpi.value}</div>
          </div>
        ))}
      </div>

      <div className="flex gap-1 flex-wrap">
        {['all', 'wash_trading', 'pump_and_dump', 'spoofing', 'abnormal_volume'].map(p => (
          <button key={p} id={'surv-filter-' + p} onClick={() => setFilter(p)}
            className={'btn text-xs px-3 py-1 ' + (filter === p ? 'btn-primary' : 'btn-secondary')}>
            {p === 'all' ? 'All Patterns' : PATTERN_LABELS[p]}
          </button>
        ))}
      </div>

      <div className="panel">
        <div className="panel-header">
          <span className="panel-title">Suspicious Activity Detections</span>
          <span className="text-2xs text-surface-500">{filtered.length} detections</span>
        </div>
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>Pattern</th><th>Severity</th><th>Confidence</th><th>Trader</th>
                <th>Broker</th><th>Instruments</th><th>Rule</th><th>Detected</th><th>False Positive</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(a => (
                <tr key={a.id}>
                  <td><span className="text-xs font-medium text-surface-200">{PATTERN_LABELS[a.pattern] ?? a.pattern}</span></td>
                  <td><span className={'badge badge-' + a.severity}>{a.severity}</span></td>
                  <td>
                    <div className="flex items-center gap-2">
                      <div className="risk-bar w-12">
                        <div className="risk-bar-fill" style={{width: (a.confidence_score*100)+'%', backgroundColor: a.confidence_score > 0.8 ? '#da3633' : a.confidence_score > 0.65 ? '#d29922' : '#3fb950'}} />
                      </div>
                      <span className="text-xs font-mono">{(a.confidence_score*100).toFixed(0)}%</span>
                    </div>
                  </td>
                  <td className="font-mono text-xs">{a.trader_code}</td>
                  <td className="font-mono text-2xs text-surface-400">{a.broker_code}</td>
                  <td className="text-xs">{a.instruments.join(', ')}</td>
                  <td className="font-mono text-2xs text-surface-400">{a.rule_id}</td>
                  <td className="text-2xs text-surface-500">{formatRelativeTime(a.created_at)}</td>
                  <td className="text-center">
                    {a.is_false_positive ? <span className="badge badge-neutral">FP</span> : <span className="text-2xs text-surface-600">—</span>}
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
