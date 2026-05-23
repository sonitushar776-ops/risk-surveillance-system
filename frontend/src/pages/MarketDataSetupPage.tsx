import React, { useState } from 'react'
import { getBrokerDataProvider } from '../api/BrokerDataProvider'
import { INDIAN_BROKERS } from '../api/angelone/DataAdapter'

type SetupTab = 'overview' | 'angelone' | 'upstox' | 'dhan' | 'fyers'

export default function MarketDataSetupPage() {
  const [activeTab, setActiveTab] = useState<SetupTab>('overview')

  return (
    <div className="page-content max-w-4xl space-y-5">
      <div className="mb-4">
        <h2 className="text-lg font-semibold text-surface-100">Broker API Integrations Directory</h2>
        <p className="text-xs text-surface-400 mt-1">
          Complete integration instructions for Indian retail developers to fetch and use free API keys from top brokers.
        </p>
      </div>

      {/* Step tabs */}
      <div className="flex gap-1 border-b border-surface-600 pb-0">
        {([
          ['overview', 'API Comparison'],
          ['angelone', 'Angel One Setup'],
          ['upstox', 'Upstox v2 Setup'],
          ['dhan', 'DhanHQ Setup'],
          ['fyers', 'Fyers Setup'],
        ] as const).map(([id, label]) => (
          <button
            key={id}
            id={`setup-tab-${id}`}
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

      {/* Overview Tab */}
      {activeTab === 'overview' && (
        <div className="space-y-4">
          <div className="panel bg-surface-800 p-4 border-l-2 border-l-primary rounded">
            <h3 className="text-sm font-semibold text-surface-200 mb-2">Zero API Fee Indian Brokerage Landscape</h3>
            <p className="text-xs text-surface-400 leading-relaxed">
              Unlike legacy systems (e.g., Zerodha Kite which charges a baseline of ₹2,000/month), modern Indian brokerages offer 
              <strong> 100% free developer APIs</strong>. We have implemented deep programmatic integrations for 
              Angel One, Upstox, Dhan HQ, and Fyers API v3, allowing you to feed live institutional dashboards from any account.
            </p>
          </div>

          {/* Broker comparison table */}
          <div className="panel bg-surface-800 border border-surface-700 rounded overflow-hidden">
            <div className="panel-header border-b border-surface-700 p-3">
              <span className="panel-title text-xs font-semibold">Indian Broker API Comparison Matrix</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-2xs text-surface-300">
                <thead>
                  <tr className="bg-surface-900 text-surface-400 border-b border-surface-700 uppercase tracking-wider">
                    <th className="p-3">Broker</th>
                    <th className="p-3">API Interface</th>
                    <th className="p-3 text-center">Cost</th>
                    <th className="p-3 text-center">OAuth 2.0</th>
                    <th className="p-3 text-center">WebSocket Feed</th>
                    <th className="p-3 text-center">Live Quotes</th>
                    <th className="p-3">Supported Markets</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-700">
                  {INDIAN_BROKERS.map(b => (
                    <tr key={b.id} className="hover:bg-surface-700/50">
                      <td className="p-3 font-semibold text-surface-200">{b.name}</td>
                      <td className="p-3 font-mono text-primary text-xs">{b.apiName}</td>
                      <td className="p-3 text-center font-medium">
                        {b.isFreeAPI ? (
                          <span className="text-success bg-success/10 px-2 py-0.5 rounded">Free</span>
                        ) : (
                          <span className="text-amber-500 bg-amber-500/10 px-2 py-0.5 rounded">₹{b.monthlyCost || 499}/mo</span>
                        )}
                      </td>
                      <td className="p-3 text-center text-xs">
                        {b.id === 'upstox' || b.id === 'zerodha' ? 'Yes (Auth Code)' : 'No (Direct Token / MPIN)'}
                      </td>
                      <td className="p-3 text-center text-xs text-success">✓</td>
                      <td className="p-3 text-center text-xs text-success">✓</td>
                      <td className="p-3 text-surface-400">{b.exchange.join(', ')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Angel One Tab */}
      {activeTab === 'angelone' && (
        <div className="space-y-4">
          <div className="panel bg-surface-800 p-4 border border-surface-700 rounded space-y-3">
            <h3 className="text-sm font-semibold text-surface-200">Angel One SmartAPI Integration Guide</h3>
            <div className="text-xs text-surface-400 space-y-2">
              <p>
                <strong>SmartAPI v3</strong> is Angel One's free interface. It works by combining an API key with standard Client ID credentials plus a multi-factor TOTP token.
              </p>
              <ol className="list-decimal pl-4 space-y-2 mt-2">
                <li>
                  Go to <a href="https://smartapi.angelbroking.com" target="_blank" rel="noreferrer" className="text-primary hover:underline">smartapi.angelbroking.com</a> and sign in.
                </li>
                <li>Click <strong>Create App</strong> and fill in the details (set redirect URL to your local dashboard).</li>
                <li>Copy the generated <strong>API Key</strong>.</li>
                <li>Enable TOTP in your Angel One mobile app (Profile → Settings → Enable TOTP) and scan/save the secret key inside an authenticator app (e.g. Google Authenticator).</li>
              </ol>
            </div>
          </div>

          <div className="panel bg-surface-800 p-4 border border-surface-700 rounded">
            <span className="block font-semibold text-xs text-surface-300 mb-2">Required .env Variables</span>
            <pre className="bg-surface-950 p-3 border border-surface-700 rounded font-mono text-2xs text-success overflow-x-auto leading-relaxed">
{`VITE_ANGELONE_API_KEY=your_smartapi_api_key
VITE_ANGELONE_CLIENT_ID=your_angelone_client_code
VITE_ANGELONE_MPIN=your_4_digit_mpin`}
            </pre>
          </div>
        </div>
      )}

      {/* Upstox Tab */}
      {activeTab === 'upstox' && (
        <div className="space-y-4">
          <div className="panel bg-surface-800 p-4 border border-surface-700 rounded space-y-3">
            <h3 className="text-sm font-semibold text-surface-200">Upstox UpLink API v2 Integration Guide</h3>
            <div className="text-xs text-surface-400 space-y-2">
              <p>
                Upstox provides a complete <strong>OAuth 2.0 flow</strong> for live quotes, historical candles, and real-time feeds.
              </p>
              <ol className="list-decimal pl-4 space-y-2 mt-2">
                <li>Log in to <a href="https://upstox.com" target="_blank" rel="noreferrer" className="text-primary hover:underline">upstox.com</a> and navigate to the Account / API section.</li>
                <li>Create a Developer App. Important: Set the redirect URL to:
                  <code className="bg-surface-900 text-amber-500 px-1 py-0.5 rounded ml-1 font-mono">http://localhost:5173/upstox/callback</code>
                </li>
                <li>Copy your <strong>API Key (Client ID)</strong> and <strong>API Secret</strong>.</li>
                <li>Navigate to the Settings tab in this dashboard, click <strong>Log in with Upstox</strong>, and follow the standard OAuth flow to link your live feed.</li>
              </ol>
            </div>
          </div>

          <div className="panel bg-surface-800 p-4 border border-surface-700 rounded">
            <span className="block font-semibold text-xs text-surface-300 mb-2">Required .env Variables</span>
            <pre className="bg-surface-950 p-3 border border-surface-700 rounded font-mono text-2xs text-success overflow-x-auto leading-relaxed">
{`VITE_UPSTOX_CLIENT_ID=your_upstox_client_id
VITE_UPSTOX_CLIENT_SECRET=your_upstox_client_secret
VITE_UPSTOX_REDIRECT_URI=http://localhost:5173/upstox/callback`}
            </pre>
          </div>
        </div>
      )}

      {/* Dhan HQ Tab */}
      {activeTab === 'dhan' && (
        <div className="space-y-4">
          <div className="panel bg-surface-800 p-4 border border-surface-700 rounded space-y-3">
            <h3 className="text-sm font-semibold text-surface-200">DhanHQ API v2 Integration Guide</h3>
            <div className="text-xs text-surface-400 space-y-2">
              <p>
                Dhan HQ API allows <strong>direct authentication</strong> via a Personal Access Token which never expires (or can be rotated), bypassing OAuth redirects entirely.
              </p>
              <ol className="list-decimal pl-4 space-y-2 mt-2">
                <li>Log in to Dhan portal: <a href="https://dhan.co" target="_blank" rel="noreferrer" className="text-primary hover:underline">dhan.co</a></li>
                <li>Go to the DhanHQ Developer section.</li>
                <li>Generate your personal Access Token.</li>
                <li>Go to Settings in this dashboard, enter your Client ID &amp; Access Token, and start querying live feeds.</li>
              </ol>
            </div>
          </div>

          <div className="panel bg-surface-800 p-4 border border-surface-700 rounded">
            <span className="block font-semibold text-xs text-surface-300 mb-2">Required .env Variables</span>
            <pre className="bg-surface-950 p-3 border border-surface-700 rounded font-mono text-2xs text-success overflow-x-auto leading-relaxed">
{`VITE_DHAN_CLIENT_ID=your_dhan_client_id
VITE_DHAN_ACCESS_TOKEN=your_personal_access_token`}
            </pre>
          </div>
        </div>
      )}

      {/* Fyers Tab */}
      {activeTab === 'fyers' && (
        <div className="space-y-4">
          <div className="panel bg-surface-800 p-4 border border-surface-700 rounded space-y-3">
            <h3 className="text-sm font-semibold text-surface-200">Fyers API v3 Integration Guide</h3>
            <div className="text-xs text-surface-400 space-y-2">
              <p>
                Fyers is heavily optimized for retail developer feeds, offering great historical resolution and 100% free streaming.
              </p>
              <ol className="list-decimal pl-4 space-y-2 mt-2">
                <li>Log in to Fyers developers: <a href="https://api.fyers.in" target="_blank" rel="noreferrer" className="text-primary hover:underline">api.fyers.in</a></li>
                <li>Create a developer app to obtain your App ID (Client ID).</li>
                <li>Generate your daily 1-day Access Token using their quick login redirect utility or Fyers companion CLI.</li>
                <li>Enter the App ID and Token in the Settings panel.</li>
              </ol>
            </div>
          </div>

          <div className="panel bg-surface-800 p-4 border border-surface-700 rounded">
            <span className="block font-semibold text-xs text-surface-300 mb-2">Required .env Variables</span>
            <pre className="bg-surface-950 p-3 border border-surface-700 rounded font-mono text-2xs text-success overflow-x-auto leading-relaxed">
{`VITE_FYERS_APP_ID=your_fyers_app_id
VITE_FYERS_ACCESS_TOKEN=your_fyers_access_token`}
            </pre>
          </div>
        </div>
      )}
    </div>
  )
}
