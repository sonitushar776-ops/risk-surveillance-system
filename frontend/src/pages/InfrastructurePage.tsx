import React, { useMemo } from 'react'
import { generateInfraMetrics } from '../data/mockData'
import { formatRelativeTime } from '../utils/format'

const COMPONENT_LABELS: Record<string, string> = {
  database: 'PostgreSQL', kafka: 'Kafka Cluster', redis: 'Redis Cache',
  api_gateway: 'API Gateway', risk_engine: 'Risk Engine', surveillance: 'Surveillance Engine',
  auth_service: 'Auth Service', alert_service: 'Alert Service', exchange_connector: 'Exchange Connector',
}

export default function InfrastructurePage() {
  const metrics = useMemo(() => generateInfraMetrics(), [])

  const healthy = metrics.filter(m => m.status === 'healthy').length
  const degraded = metrics.filter(m => m.status === 'degraded').length
  const critical = metrics.filter(m => m.status === 'critical').length

  return (
    <div className="page-content space-y-4">
      <div className="grid grid-cols-4 gap-3">
        <div className="metric-card">
          <div className="metric-label">Overall Health</div>
          <div className="metric-value text-success">{((healthy / metrics.length) * 100).toFixed(0)}%</div>
        </div>
        <div className="metric-card">
          <div className="metric-label">Healthy Services</div>
          <div className="metric-value text-success">{healthy}/{metrics.length}</div>
        </div>
        <div className="metric-card">
          <div className="metric-label">Degraded</div>
          <div className={`metric-value ${degraded > 0 ? 'text-warning' : 'text-surface-400'}`}>{degraded}</div>
        </div>
        <div className="metric-card">
          <div className="metric-label">Critical</div>
          <div className={`metric-value ${critical > 0 ? 'text-danger' : 'text-surface-400'}`}>{critical}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {metrics.map(m => (
          <div key={m.id} className={`panel ${m.status === 'critical' ? 'border-danger/40' : m.status === 'degraded' ? 'border-warning/30' : ''}`}>
            <div className="panel-header">
              <div className="flex items-center gap-2">
                <div className={`infra-status-dot infra-status-${m.status}`} />
                <span className="panel-title">{COMPONENT_LABELS[m.component] ?? m.component}</span>
              </div>
              <span className={`badge ${m.status === 'healthy' ? 'badge-low' : m.status === 'degraded' ? 'badge-medium' : 'badge-critical'}`}>
                {m.status}
              </span>
            </div>
            <div className="panel-body grid grid-cols-2 gap-2">
              {m.cpu_percent !== undefined && (
                <Metric label="CPU" value={`${m.cpu_percent.toFixed(1)}%`}
                  warning={m.cpu_percent > 80} danger={m.cpu_percent > 90} />
              )}
              {m.memory_percent !== undefined && (
                <Metric label="Memory" value={`${m.memory_percent.toFixed(1)}%`}
                  warning={m.memory_percent > 75} danger={m.memory_percent > 90} />
              )}
              {m.latency_ms !== undefined && (
                <Metric label="Latency" value={`${m.latency_ms.toFixed(1)}ms`}
                  warning={m.latency_ms > 100} danger={m.latency_ms > 500} />
              )}
              {m.requests_per_sec !== undefined && (
                <Metric label="RPS" value={`${m.requests_per_sec.toFixed(0)}`} />
              )}
              {m.kafka_lag !== undefined && (
                <Metric label="Kafka Lag" value={`${m.kafka_lag}`}
                  warning={m.kafka_lag > 1000} danger={m.kafka_lag > 5000} />
              )}
              {m.error_rate !== undefined && (
                <Metric label="Error Rate" value={`${(m.error_rate * 100).toFixed(2)}%`}
                  warning={m.error_rate > 0.01} danger={m.error_rate > 0.05} />
              )}
            </div>
            <div className="px-4 pb-2 text-2xs text-surface-600 font-mono">
              {m.component_id} · {formatRelativeTime(m.collected_at)}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function Metric({ label, value, warning, danger }: {
  label: string; value: string; warning?: boolean; danger?: boolean
}) {
  return (
    <div className="text-center p-2 bg-surface-700 rounded">
      <div className="text-2xs text-surface-500 mb-0.5">{label}</div>
      <div className={`text-xs font-mono font-semibold ${danger ? 'text-danger' : warning ? 'text-warning' : 'text-surface-200'}`}>
        {value}
      </div>
    </div>
  )
}
