/**
 * Traders Page — Compliance & Risk Leaderboard
 * ============================================
 * Displays a high-density, real-time list of all active traders,
 * their gross/net exposures, margin utilizations, and real-time risk scores.
 * Compliance officers can search, filter, and suspend/unsuspend traders dynamically.
 */

import React, { useState, useEffect } from 'react'
import { generateTraders, generateBrokers } from '../data/mockData'
import type { Trader } from '../types'
import { formatCurrency, formatPercentage } from '../utils/format'

export default function TradersPage() {
  const [traders, setTraders] = useState<Trader[]>([])
  const [search, setSearch] = useState('')
  const [riskFilter, setRiskFilter] = useState<'all' | 'critical' | 'high' | 'normal'>('all')

  useEffect(() => {
    // Bootstrap from static mock data
    const brokers = generateBrokers()
    const list = generateTraders(brokers)
    setTraders(list)
  }, [])

  const handleToggleSuspend = (id: string) => {
    setTraders(prev => prev.map(t => {
      if (t.id !== id) return t
      const nextSuspended = !t.is_suspended
      return {
        ...t,
        is_suspended: nextSuspended,
        risk_score: nextSuspended ? 95 : 25, // increase score if suspended as a block, or reset
      }
    }))
  }

  // Filter & Search Logic
  const filtered = traders.filter(t => {
    const matchesSearch = t.full_name.toLowerCase().includes(search.toLowerCase()) || 
                          t.trader_code.toLowerCase().includes(search.toLowerCase()) ||
                          (t.broker_code && t.broker_code.toLowerCase().includes(search.toLowerCase()))

    if (riskFilter === 'all') return matchesSearch
    if (riskFilter === 'critical') return matchesSearch && t.risk_score >= 80
    if (riskFilter === 'high') return matchesSearch && t.risk_score >= 60 && t.risk_score < 80
    if (riskFilter === 'normal') return matchesSearch && t.risk_score < 60
    return matchesSearch
  })

  return (
    <div className="page-content space-y-4">
      {/* Page Header */}
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-lg font-semibold text-surface-100">Trader Surveillance Directory</h2>
          <p className="text-2xs text-surface-400 mt-0.5">
            Real-time margin, leverage, and exposure telemetry across link accounts.
          </p>
        </div>
        <div className="flex gap-2">
          <span className="badge badge-low text-2xs">Total: {traders.length}</span>
          <span className="badge badge-critical text-2xs">Suspended: {traders.filter(t => t.is_suspended).length}</span>
        </div>
      </div>

      {/* Control Strip */}
      <div className="panel p-3 flex flex-col md:flex-row justify-between gap-3 items-center">
        <input
          type="text"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search by Trader Name, Code, or Broker..."
          className="form-input w-full md:max-w-sm text-xs font-mono"
        />
        <div className="flex gap-1">
          {([
            ['all', 'All Risk Tiers'],
            ['critical', 'Critical (≥80)'],
            ['high', 'High (60-79)'],
            ['normal', 'Normal (<60)'],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setRiskFilter(id)}
              className={`px-3 py-1 text-2xs rounded font-medium transition-colors ${
                riskFilter === id
                  ? 'bg-primary text-white'
                  : 'bg-surface-700 text-surface-400 hover:text-surface-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Traders Grid Table */}
      <div className="panel overflow-hidden border border-surface-700">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-2xs text-surface-300">
            <thead>
              <tr className="bg-surface-900 text-surface-400 border-b border-surface-700 uppercase tracking-wider font-mono">
                <th className="p-3">Trader Code</th>
                <th className="p-3">Trader Name</th>
                <th className="p-3">Linked Broker</th>
                <th className="p-3 text-right">Daily P&amp;L</th>
                <th className="p-3 text-right">Gross Exposure</th>
                <th className="p-3 text-right">Margin Utilized</th>
                <th className="p-3 text-center">Risk Score</th>
                <th className="p-3 text-center">Status</th>
                <th className="p-3 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-700">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="p-4 text-center text-surface-500 font-mono">
                    No matching trader accounts found.
                  </td>
                </tr>
              ) : (
                filtered.map(t => {
                  const riskScore = Math.round(t.risk_score)
                  const totalMargin = t.margin_used + t.margin_available
                  const marginPct = totalMargin > 0 ? (t.margin_used / totalMargin) : 0

                  return (
                    <tr key={t.id} className={`hover:bg-surface-700/30 ${t.is_suspended ? 'bg-danger/5' : ''}`}>
                      <td className="p-3 font-mono font-semibold text-surface-200">{t.trader_code}</td>
                      <td className="p-3 font-medium text-surface-100">{t.full_name}</td>
                      <td className="p-3">
                        <div className="flex flex-col">
                          <span className="font-mono text-surface-300">{t.broker_code}</span>
                          <span className="text-3xs text-surface-500">{t.broker_name}</span>
                        </div>
                      </td>
                      <td className={`p-3 text-right font-mono font-semibold ${t.daily_pnl >= 0 ? 'text-success' : 'text-danger'}`}>
                        {t.daily_pnl >= 0 ? '+' : ''}{formatCurrency(t.daily_pnl)}
                      </td>
                      <td className="p-3 text-right font-mono text-surface-200">
                        {formatCurrency(t.gross_exposure)}
                      </td>
                      <td className="p-3 text-right">
                        <div className="flex flex-col items-end">
                          <span className="font-mono text-surface-200">{formatCurrency(t.margin_used)}</span>
                          <span className="text-3xs text-surface-500">{formatPercentage(marginPct)}</span>
                        </div>
                      </td>
                      <td className="p-3 text-center">
                        <span className={`px-2 py-0.5 rounded-full font-mono font-bold ${
                          riskScore >= 80 ? 'bg-danger/15 text-danger' :
                          riskScore >= 60 ? 'bg-amber-500/15 text-amber-500' :
                          'bg-success/15 text-success'
                        }`}>
                          {riskScore}
                        </span>
                      </td>
                      <td className="p-3 text-center">
                        <span className={`badge ${t.is_suspended ? 'badge-critical' : 'badge-low'}`}>
                          {t.is_suspended ? 'Suspended' : 'Active'}
                        </span>
                      </td>
                      <td className="p-3 text-center">
                        <button
                          onClick={() => handleToggleSuspend(t.id)}
                          className={`px-2.5 py-1 rounded text-3xs font-semibold uppercase tracking-wider transition-all border ${
                            t.is_suspended
                              ? 'bg-success/10 text-success border-success/30 hover:bg-success/25'
                              : 'bg-danger/10 text-danger border-danger/30 hover:bg-danger/25'
                          }`}
                        >
                          {t.is_suspended ? 'Activate' : 'Suspend'}
                        </button>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
