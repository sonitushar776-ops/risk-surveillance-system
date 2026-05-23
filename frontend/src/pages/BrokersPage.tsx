/**
 * Brokers Page — Global Broker Directory & Limits Management
 * ==========================================================
 * Displays institutional broker information, active limits config,
 * regulatory license numbers, and gateway states. Compliance Admins
 * can dynamically tune limits (max daily loss, max net exposure, leverage ceilings).
 */

import React, { useState, useEffect } from 'react'
import { generateBrokers } from '../data/mockData'
import type { Broker } from '../types'
import { formatCurrency } from '../utils/format'

export default function BrokersPage() {
  const [brokers, setBrokers] = useState<Broker[]>([])
  const [search, setSearch] = useState('')
  const [selectedBroker, setSelectedBroker] = useState<Broker | null>(null)
  
  // Settings adjustment state
  const [maxLoss, setMaxLoss] = useState(0)
  const [maxLev, setMaxLev] = useState(10)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const list = generateBrokers()
    setBrokers(list)
  }, [])

  const handleOpenConfig = (b: Broker) => {
    setSelectedBroker(b)
    setMaxLoss(b.max_daily_loss)
    setMaxLev(b.max_leverage)
  }

  const handleSaveConfig = () => {
    if (!selectedBroker) return
    setSaving(true)
    setTimeout(() => {
      setBrokers(prev => prev.map(b => {
        if (b.id !== selectedBroker.id) return b
        return {
          ...b,
          max_daily_loss: maxLoss,
          max_leverage: maxLev,
        }
      }))
      setSaving(false)
      setSelectedBroker(null)
    }, 800)
  }

  const filtered = brokers.filter(b => {
    return b.name.toLowerCase().includes(search.toLowerCase()) || 
           b.code.toLowerCase().includes(search.toLowerCase())
  })

  return (
    <div className="page-content space-y-4">
      {/* Header bar */}
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-lg font-semibold text-surface-100">Broker Clearing &amp; Limits Directory</h2>
          <p className="text-2xs text-surface-400 mt-0.5">
            Configure clearing house maximum limits, margin multipliers, and license registrations globally.
          </p>
        </div>
        <span className="badge badge-low text-2xs font-mono">Regulated Clearing Nodes: {brokers.length}</span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        
        {/* Left Side: Directory Grid */}
        <div className="lg:col-span-2 space-y-3">
          <div className="panel p-3">
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Filter by Broker Code or Clearing Agent Name..."
              className="form-input text-xs font-mono w-full"
            />
          </div>

          <div className="panel overflow-hidden border border-surface-700">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-2xs text-surface-300">
                <thead>
                  <tr className="bg-surface-900 text-surface-400 border-b border-surface-700 uppercase tracking-wider font-mono">
                    <th className="p-3">Clearing Code</th>
                    <th className="p-3">Broker/Agent Name</th>
                    <th className="p-3">SEBI License</th>
                    <th className="p-3 text-right">Max Net Exposure</th>
                    <th className="p-3 text-right">Daily Loss Cap</th>
                    <th className="p-3 text-center">Max Leverage</th>
                    <th className="p-3 text-center">Risk Settings</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-700">
                  {filtered.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-4 text-center text-surface-500 font-mono">
                        No clearing agents match filter constraints.
                      </td>
                    </tr>
                  ) : (
                    filtered.map(b => (
                      <tr key={b.id} className="hover:bg-surface-700/30">
                        <td className="p-3 font-mono font-semibold text-primary">{b.code}</td>
                        <td className="p-3 font-medium text-surface-100">{b.name}</td>
                        <td className="p-3 font-mono text-surface-400">{b.license_number}</td>
                        <td className="p-3 text-right font-mono text-surface-200">{formatCurrency(b.max_net_exposure)}</td>
                        <td className="p-3 text-right font-mono text-surface-200">{formatCurrency(b.max_daily_loss)}</td>
                        <td className="p-3 text-center font-mono font-bold text-surface-200">{b.max_leverage}x</td>
                        <td className="p-3 text-center">
                          <button
                            onClick={() => handleOpenConfig(b)}
                            className="bg-primary/10 hover:bg-primary/25 text-primary border border-primary/30 px-2 py-0.5 rounded text-3xs font-semibold uppercase"
                          >
                            Configure
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Right Side: Quick Adjustment panel */}
        <div className="space-y-4">
          {selectedBroker ? (
            <div className="panel bg-surface-800 border border-surface-700 rounded p-4 space-y-4">
              <div>
                <h3 className="font-semibold text-xs text-surface-200">Adjust Thresholds: {selectedBroker.code}</h3>
                <span className="text-3xs text-surface-500 font-mono block mt-0.5">{selectedBroker.name}</span>
              </div>

              <div className="space-y-3 text-2xs">
                <div>
                  <label className="form-label mb-1" htmlFor="broker-daily-loss">Max Daily Loss Limit (INR)</label>
                  <input
                    id="broker-daily-loss"
                    type="number"
                    value={maxLoss}
                    onChange={e => setMaxLoss(Number(e.target.value))}
                    className="form-input font-mono w-full"
                  />
                </div>

                <div>
                  <label className="form-label mb-1" htmlFor="broker-leverage">Max Allowed Leverage (Multiplier)</label>
                  <select
                    id="broker-leverage"
                    value={maxLev}
                    onChange={e => setMaxLev(Number(e.target.value))}
                    className="form-input font-mono w-full"
                  >
                    {[5, 10, 15, 20, 25, 30].map(val => (
                      <option key={val} value={val}>{val}x Margin</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex gap-2">
                <button
                  onClick={handleSaveConfig}
                  disabled={saving}
                  className="flex-1 btn-primary py-1.5 text-2xs font-semibold"
                >
                  {saving ? 'Saving...' : 'Apply Limits'}
                </button>
                <button
                  onClick={() => setSelectedBroker(null)}
                  className="flex-1 bg-surface-700 hover:bg-surface-600 text-surface-300 py-1.5 text-2xs font-semibold rounded border border-surface-600"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="panel bg-surface-800 border border-surface-700 rounded p-4 flex flex-col items-center justify-center text-center h-48">
              <div className="w-8 h-8 rounded-full bg-surface-700 flex items-center justify-center mb-2">
                <span className="text-surface-500 font-bold">⚙</span>
              </div>
              <h4 className="text-2xs font-semibold text-surface-300">Risk Threshold Tuning</h4>
              <p className="text-3xs text-surface-500 max-w-xs mt-1 leading-relaxed">
                Select any registered clearing agent code on the directory to tune real-time leverage caps and daily losses.
              </p>
            </div>
          )}
        </div>

      </div>
    </div>
  )
}
