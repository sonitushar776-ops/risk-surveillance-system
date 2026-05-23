/**
 * Settings Page — Multi-Broker Configuration Panel
 * ================================================
 * Enables the configuration, testing, and selection of live Indian market brokers:
 *  - Angel One (SmartAPI v3)
 *  - Upstox (v2 OAuth)
 *  - Dhan (HQ API v2)
 *  - Fyers (API v3)
 *  - Synthetic (Deterministic Fallback)
 */

import React, { useState, useEffect } from 'react'
import { getBrokerDataProvider, type BrokerProvider, type ProviderStatus } from '../api/BrokerDataProvider'
import { getMarketDataService } from '../api/angelone/MarketDataService'
import { getUpstoxService } from '../api/upstox/UpstoxMarketDataService'
import { getDhanService } from '../api/dhan/DhanMarketDataService'
import { getFyersService } from '../api/fyers/FyersMarketDataService'
import { useNavigate } from 'react-router-dom'
import { marketStatus } from '../utils/format'

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState<'market-data' | 'general' | 'notifications'>('market-data')
  const navigate = useNavigate()
  const { open: mktOpen, label: mktLabel } = marketStatus()

  // Unified State
  const provider = getBrokerDataProvider()
  const [preferred, setPreferred] = useState<BrokerProvider>(provider.preferredProvider)
  const [status, setStatus] = useState<ProviderStatus>(provider.getStatus())

  // Form inputs
  const [angelClientId, setAngelClientId] = useState(localStorage.getItem('angelone_client_id') ?? '')
  const [angelMpin, setAngelMpin] = useState(localStorage.getItem('angelone_mpin') ?? '')
  const [angelTotp, setAngelTotp] = useState('')
  const [angelConnecting, setAngelConnecting] = useState(false)
  const [angelError, setAngelError] = useState('')

  const [dhanClientId, setDhanClientId] = useState(localStorage.getItem('dhan_client_id') ?? '')
  const [dhanToken, setDhanToken] = useState(localStorage.getItem('dhan_access_token') ?? '')
  const [dhanConnecting, setDhanConnecting] = useState(false)
  const [dhanError, setDhanError] = useState('')

  const [fyersAppId, setFyersAppId] = useState(localStorage.getItem('fyers_app_id') ?? '')
  const [fyersToken, setFyersToken] = useState(localStorage.getItem('fyers_access_token') ?? '')
  const [fyersConnecting, setFyersConnecting] = useState(false)
  const [fyersError, setFyersError] = useState('')

  useEffect(() => {
    const timer = setInterval(() => {
      setStatus(provider.getStatus())
    }, 2000)
    return () => clearInterval(timer)
  }, [provider])

  const handleProviderChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const nextVal = e.target.value as BrokerProvider
    provider.setPreferredProvider(nextVal)
    setPreferred(nextVal)
    setStatus(provider.getStatus())
  }

  // ─── Angel One Authentication ────────────────────────────────────────────────
  const handleConnectAngel = async (e: React.FormEvent) => {
    e.preventDefault()
    setAngelConnecting(true)
    setAngelError('')
    try {
      localStorage.setItem('angelone_client_id', angelClientId)
      localStorage.setItem('angelone_mpin', angelMpin)
      await getMarketDataService().authenticate(angelClientId, angelMpin, angelTotp)
      setStatus(provider.getStatus())
    } catch (err: any) {
      setAngelError(err.message || 'Authentication failed. Verify credentials.')
    } finally {
      setAngelConnecting(false)
    }
  }

  // ─── Upstox Login ─────────────────────────────────────────────────────────────
  const handleConnectUpstox = () => {
    try {
      getUpstoxService().initiateOAuthLogin()
    } catch (err: any) {
      alert('Upstox initiation failed: ' + err.message)
    }
  }

  // ─── Dhan Authentication ──────────────────────────────────────────────────────
  const handleConnectDhan = async (e: React.FormEvent) => {
    e.preventDefault()
    setDhanConnecting(true)
    setDhanError('')
    try {
      localStorage.setItem('dhan_client_id', dhanClientId)
      localStorage.setItem('dhan_access_token', dhanToken)
      
      // Attempt a sample holdings request to verify token validity
      const service = getDhanService()
      await service.client.getHoldings()
      setStatus(provider.getStatus())
    } catch (err: any) {
      setDhanError(err.message || 'Token verification failed. Verify access token.')
    } finally {
      setDhanConnecting(false)
    }
  }

  // ─── Fyers Authentication ────────────────────────────────────────────────────
  const handleConnectFyers = async (e: React.FormEvent) => {
    e.preventDefault()
    setFyersConnecting(true)
    setFyersError('')
    try {
      localStorage.setItem('fyers_app_id', fyersAppId)
      localStorage.setItem('fyers_access_token', fyersToken)
      
      // Attempt a sample holdings check
      const service = getFyersService()
      await service.client.getHoldings()
      setStatus(provider.getStatus())
    } catch (err: any) {
      setFyersError(err.message || 'Authentication check failed. Verify App ID & Access Token.')
    } finally {
      setFyersConnecting(false)
    }
  }

  const handleDisconnect = (broker: string) => {
    if (broker === 'upstox') {
      getUpstoxService().logout()
    } else if (broker === 'angelone') {
      window.location.reload()
    } else if (broker === 'dhan') {
      localStorage.removeItem('dhan_access_token')
      window.location.reload()
    } else if (broker === 'fyers') {
      localStorage.removeItem('fyers_access_token')
      window.location.reload()
    }
    setStatus(provider.getStatus())
  }

  return (
    <div className="page-content max-w-4xl space-y-4">
      {/* Header bar */}
      <div className="flex gap-1 border-b border-surface-600 pb-0">
        {([
          ['market-data', 'Market Data Providers'],
          ['general', 'General Settings'],
          ['notifications', 'Notifications & Alerts'],
        ] as const).map(([id, label]) => (
          <button
            key={id}
            id={`settings-tab-${id}`}
            onClick={() => setActiveTab(id)}
            className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors -mb-px ${
              activeTab === id
                ? 'border-primary text-primary'
                : 'border-transparent text-surface-500 hover:text-surface-300'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* ─── Market Data Tab ─────────────────────────────────────────────────── */}
      {activeTab === 'market-data' && (
        <div className="space-y-4">
          
          {/* Active Selector Panel */}
          <div className="panel bg-surface-850 p-4 border border-surface-700 rounded flex items-center justify-between">
            <div className="space-y-1">
              <h2 className="text-sm font-semibold text-surface-200">Preferred Market Data Provider</h2>
              <p className="text-2xs text-surface-500">
                Choose the broker gateway that will feed real-time risk scores and charts.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <div className="text-right">
                <span className="text-2xs block text-surface-500">Active Source</span>
                <span className={`text-xs font-mono font-bold ${status.isLive ? 'text-success' : 'text-amber-500'}`}>
                  {status.provider}
                </span>
              </div>
              <select
                id="settings-preferred-broker"
                value={preferred}
                onChange={handleProviderChange}
                className="bg-surface-900 border border-surface-600 rounded text-xs px-2.5 py-1.5 text-surface-200 font-medium focus:ring-1 focus:ring-primary focus:border-primary"
              >
                <option value="auto">Auto Fallback Chain</option>
                <option value="upstox">Upstox v2</option>
                <option value="angelone">Angel One SmartAPI</option>
                <option value="dhan">Dhan HQ</option>
                <option value="fyers">Fyers API v3</option>
                <option value="synthetic">Synthetic (Demo)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            
            {/* 1. Upstox Panel */}
            <div className="panel bg-surface-800 border border-surface-700 rounded p-4 flex flex-col justify-between">
              <div>
                <div className="flex justify-between items-center mb-3">
                  <span className="font-semibold text-xs text-surface-200">Upstox v2 (UpLink)</span>
                  <span className={`text-2xs px-2 py-0.5 rounded ${getUpstoxService().isAuthenticated ? 'bg-success/15 text-success' : 'bg-surface-700 text-surface-500'}`}>
                    {getUpstoxService().isAuthenticated ? 'Authenticated' : 'Disconnected'}
                  </span>
                </div>
                <p className="text-2xs text-surface-400 mb-4">
                  Offers modern OAuth-based authorization. Generate your free key in the Upstox developer portal.
                </p>
              </div>

              {getUpstoxService().isAuthenticated ? (
                <div className="space-y-2 mt-4">
                  <div className="bg-surface-900 p-2 border border-surface-700 rounded text-2xs space-y-1">
                    <div className="flex justify-between"><span className="text-surface-500">User ID</span><span className="text-surface-300 font-mono">{getUpstoxService().session?.userId}</span></div>
                    <div className="flex justify-between"><span className="text-surface-500">Email</span><span className="text-surface-300">{getUpstoxService().session?.userEmail}</span></div>
                  </div>
                  <button
                    onClick={() => handleDisconnect('upstox')}
                    className="w-full bg-danger/10 hover:bg-danger/25 text-danger border border-danger/30 text-2xs py-1.5 rounded"
                  >
                    Disconnect Session
                  </button>
                </div>
              ) : (
                <button
                  onClick={handleConnectUpstox}
                  className="w-full bg-primary hover:bg-primary/95 text-white text-2xs font-semibold py-1.5 rounded transition-all"
                >
                  Log in with Upstox
                </button>
              )}
            </div>

            {/* 2. Angel One Panel */}
            <div className="panel bg-surface-800 border border-surface-700 rounded p-4 flex flex-col justify-between">
              <div>
                <div className="flex justify-between items-center mb-3">
                  <span className="font-semibold text-xs text-surface-200">Angel One SmartAPI</span>
                  <span className={`text-2xs px-2 py-0.5 rounded ${getMarketDataService().authenticated ? 'bg-success/15 text-success' : 'bg-surface-700 text-surface-500'}`}>
                    {getMarketDataService().authenticated ? 'Connected' : 'Disconnected'}
                  </span>
                </div>
                <p className="text-2xs text-surface-400 mb-3">
                  Requires Client ID, MPIN, and TOTP authentication. Fast feed connectivity.
                </p>
              </div>

              {getMarketDataService().authenticated ? (
                <button
                  onClick={() => handleDisconnect('angelone')}
                  className="w-full bg-danger/10 hover:bg-danger/25 text-danger border border-danger/30 text-2xs py-1.5 rounded mt-4"
                >
                  Disconnect Session
                </button>
              ) : (
                <form onSubmit={handleConnectAngel} className="space-y-2 mt-2">
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={angelClientId}
                      onChange={e => setAngelClientId(e.target.value)}
                      placeholder="Client ID"
                      className="bg-surface-900 border border-surface-700 rounded text-2xs px-2 py-1 text-surface-200 font-mono"
                    />
                    <input
                      type="password"
                      value={angelMpin}
                      onChange={e => setAngelMpin(e.target.value)}
                      placeholder="4-digit MPIN"
                      className="bg-surface-900 border border-surface-700 rounded text-2xs px-2 py-1 text-surface-200 font-mono"
                      maxLength={4}
                    />
                  </div>
                  <input
                    type="text"
                    value={angelTotp}
                    onChange={e => setAngelTotp(e.target.value)}
                    placeholder="TOTP Code from Authenticator"
                    className="w-full bg-surface-900 border border-surface-700 rounded text-2xs px-2 py-1 text-surface-200 font-mono"
                    maxLength={6}
                  />
                  {angelError && <div className="text-2xs text-danger">{angelError}</div>}
                  <button
                    type="submit"
                    disabled={angelConnecting}
                    className="w-full bg-primary hover:bg-primary/95 text-white text-2xs font-semibold py-1.5 rounded transition-all"
                  >
                    {angelConnecting ? 'Authenticating...' : 'Connect SmartAPI'}
                  </button>
                </form>
              )}
            </div>

            {/* 3. Dhan HQ Panel */}
            <div className="panel bg-surface-800 border border-surface-700 rounded p-4 flex flex-col justify-between">
              <div>
                <div className="flex justify-between items-center mb-3">
                  <span className="font-semibold text-xs text-surface-200">Dhan HQ API</span>
                  <span className={`text-2xs px-2 py-0.5 rounded ${getDhanService().isAuthenticated ? 'bg-success/15 text-success' : 'bg-surface-700 text-surface-500'}`}>
                    {getDhanService().isAuthenticated ? 'Connected' : 'Disconnected'}
                  </span>
                </div>
                <p className="text-2xs text-surface-400 mb-3">
                  Paste your permanent Personal Access Token directly from the Dhan developer settings.
                </p>
              </div>

              {getDhanService().isAuthenticated ? (
                <button
                  onClick={() => handleDisconnect('dhan')}
                  className="w-full bg-danger/10 hover:bg-danger/25 text-danger border border-danger/30 text-2xs py-1.5 rounded mt-4"
                >
                  Disconnect Session
                </button>
              ) : (
                <form onSubmit={handleConnectDhan} className="space-y-2 mt-2">
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={dhanClientId}
                      onChange={e => setDhanClientId(e.target.value)}
                      placeholder="Dhan Client ID"
                      className="w-full bg-surface-900 border border-surface-700 rounded text-2xs px-2 py-1 text-surface-200 font-mono"
                    />
                    <input
                      type="password"
                      value={dhanToken}
                      onChange={e => setDhanToken(e.target.value)}
                      placeholder="Dhan Personal Access Token"
                      className="w-full bg-surface-900 border border-surface-700 rounded text-2xs px-2 py-1 text-surface-200 font-mono"
                    />
                  </div>
                  {dhanError && <div className="text-2xs text-danger">{dhanError}</div>}
                  <button
                    type="submit"
                    disabled={dhanConnecting}
                    className="w-full bg-primary hover:bg-primary/95 text-white text-2xs font-semibold py-1.5 rounded transition-all"
                  >
                    {dhanConnecting ? 'Authenticating...' : 'Connect DhanHQ'}
                  </button>
                </form>
              )}
            </div>

            {/* 4. Fyers Panel */}
            <div className="panel bg-surface-800 border border-surface-700 rounded p-4 flex flex-col justify-between">
              <div>
                <div className="flex justify-between items-center mb-3">
                  <span className="font-semibold text-xs text-surface-200">Fyers API v3</span>
                  <span className={`text-2xs px-2 py-0.5 rounded ${getFyersService().isAuthenticated ? 'bg-success/15 text-success' : 'bg-surface-700 text-surface-500'}`}>
                    {getFyersService().isAuthenticated ? 'Connected' : 'Disconnected'}
                  </span>
                </div>
                <p className="text-2xs text-surface-400 mb-3">
                  Configure with your App ID and daily token for high fidelity real-time surveillance feeds.
                </p>
              </div>

              {getFyersService().isAuthenticated ? (
                <button
                  onClick={() => handleDisconnect('fyers')}
                  className="w-full bg-danger/10 hover:bg-danger/25 text-danger border border-danger/30 text-2xs py-1.5 rounded mt-4"
                >
                  Disconnect Session
                </button>
              ) : (
                <form onSubmit={handleConnectFyers} className="space-y-2 mt-2">
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={fyersAppId}
                      onChange={e => setFyersAppId(e.target.value)}
                      placeholder="Fyers App ID"
                      className="w-full bg-surface-900 border border-surface-700 rounded text-2xs px-2 py-1 text-surface-200 font-mono"
                    />
                    <input
                      type="password"
                      value={fyersToken}
                      onChange={e => setFyersToken(e.target.value)}
                      placeholder="Fyers 1-Day Access Token"
                      className="w-full bg-surface-900 border border-surface-700 rounded text-2xs px-2 py-1 text-surface-200 font-mono"
                    />
                  </div>
                  {fyersError && <div className="text-2xs text-danger">{fyersError}</div>}
                  <button
                    type="submit"
                    disabled={fyersConnecting}
                    className="w-full bg-primary hover:bg-primary/95 text-white text-2xs font-semibold py-1.5 rounded transition-all"
                  >
                    {fyersConnecting ? 'Authenticating...' : 'Connect Fyers'}
                  </button>
                </form>
              )}
            </div>

          </div>

          {/* Supported data details */}
          <div className="panel bg-surface-800 border border-surface-700 rounded p-4">
            <h3 className="font-semibold text-xs text-surface-200 mb-3">Supported Real-Time Surveillance Coverage</h3>
            <div className="grid grid-cols-2 gap-2 text-2xs">
              {[
                { label: 'NSE Equities', detail: 'Real-time quotes & index feeds', enabled: true },
                { label: 'BSE Equities', detail: 'Primary equity constituents', enabled: true },
                { label: 'Options Chain', detail: 'F&O pricing and open interest details', enabled: true },
                { label: 'Intraday Candles', detail: 'Historical ticks down to 1min intervals', enabled: true },
                { label: 'WebSocket Stream', detail: 'Direct feed for risk exposure engines', enabled: true },
                { label: 'Commodities (MCX)', detail: 'Simulated baseline for precious metals', enabled: false },
              ].map(item => (
                <div key={item.label} className="flex gap-2 p-2 bg-surface-900 rounded">
                  <div className={`w-1.5 h-1.5 rounded-full mt-1 ${item.enabled ? 'bg-success' : 'bg-surface-500'}`} />
                  <div>
                    <span className="font-semibold block text-surface-300">{item.label}</span>
                    <span className="text-surface-500">{item.detail}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ─── General Tab ─────────────────────────────────────────────────────── */}
      {activeTab === 'general' && (
        <div className="panel bg-surface-800 border border-surface-700 rounded p-4 space-y-4">
          <p className="text-xs text-surface-400">System settings configured at backend configuration levels.</p>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-2 border-b border-surface-700">
              <span className="text-surface-500">Platform Version</span>
              <span className="text-surface-200 font-mono">v1.0.0</span>
            </div>
            <div className="flex justify-between py-2 border-b border-surface-700">
              <span className="text-surface-500">Supported Markets</span>
              <span className="text-surface-200">NSE / BSE / F&O</span>
            </div>
            <div className="flex justify-between py-2 border-b border-surface-700">
              <span className="text-surface-500">Timezone</span>
              <span className="text-surface-200">IST (UTC+05:30)</span>
            </div>
            <div className="flex justify-between py-2">
              <span className="text-surface-500">Base Currency</span>
              <span className="text-surface-200">INR (₹)</span>
            </div>
          </div>
        </div>
      )}

      {/* ─── Notifications Tab ───────────────────────────────────────────────── */}
      {activeTab === 'notifications' && (
        <div className="panel bg-surface-800 border border-surface-700 rounded p-4">
          <p className="text-xs text-surface-400">
            Alert notification routing thresholds can be managed dynamically by Admin users in alert-service settings.
          </p>
        </div>
      )}
    </div>
  )
}
