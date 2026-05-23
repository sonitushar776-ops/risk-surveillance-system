import React, { useMemo } from 'react'
import { generateAuditLogs } from '../data/mockData'
import { formatTimestamp, truncateHash } from '../utils/format'

export default function AuditLogPage() {
  const logs = useMemo(() => generateAuditLogs(), [])

  return (
    <div className="page-content space-y-4">
      <div className="grid grid-cols-3 gap-3">
        <div className="metric-card">
          <div className="metric-label">Total Entries</div>
          <div className="metric-value">{logs.length}</div>
        </div>
        <div className="metric-card">
          <div className="metric-label">Chain Integrity</div>
          <div className="metric-value text-success">Valid</div>
          <div className="text-2xs text-surface-500 mt-0.5">SHA-256 hash chain intact</div>
        </div>
        <div className="metric-card">
          <div className="metric-label">Unique Actors</div>
          <div className="metric-value">{new Set(logs.map(l => l.actor_email)).size}</div>
        </div>
      </div>

      <div className="panel border-l-2 border-l-success">
        <div className="panel-body flex items-center gap-2">
          <div className="w-1.5 h-1.5 rounded-full bg-success" />
          <span className="text-xs text-success font-medium">Audit chain integrity verified</span>
          <span className="text-2xs text-surface-500 ml-2">
            All {logs.length} entries verified — SHA-256 hash chain intact, HMAC signatures valid
          </span>
        </div>
      </div>

      <div className="panel">
        <div className="panel-header">
          <span className="panel-title">Immutable Audit Log</span>
          <span className="text-2xs text-surface-500">Tamper-proof · AES-256 encrypted · Hash chained</span>
        </div>
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>#</th><th>Timestamp</th><th>Actor</th><th>Role</th>
                <th>Action</th><th>Entity</th><th>IP Address</th>
                <th>Current Hash</th><th>Prev Hash</th>
              </tr>
            </thead>
            <tbody>
              {logs.map(log => (
                <tr key={log.id}>
                  <td className="font-mono text-2xs text-surface-500">{log.sequence_num}</td>
                  <td className="text-2xs text-surface-400">{formatTimestamp(log.timestamp)}</td>
                  <td className="text-xs font-mono">{log.actor_email}</td>
                  <td className="text-2xs text-surface-500 capitalize">{log.actor_role?.replace(/_/g, ' ')}</td>
                  <td>
                    <span className="bg-surface-700 px-1.5 py-0.5 rounded text-2xs font-mono text-surface-200">
                      {log.action}
                    </span>
                  </td>
                  <td className="text-2xs text-surface-400">{log.entity_type}</td>
                  <td className="font-mono text-2xs text-surface-500">{log.ip_address}</td>
                  <td>
                    <span className="font-mono text-2xs text-surface-500" title={log.current_hash}>
                      {truncateHash(log.current_hash, 8)}
                    </span>
                  </td>
                  <td>
                    <span className="font-mono text-2xs text-surface-600" title={log.prev_hash}>
                      {truncateHash(log.prev_hash, 8)}
                    </span>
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
