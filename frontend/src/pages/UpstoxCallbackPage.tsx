/**
 * Upstox OAuth Callback Page
 * ===========================
 * Handles the OAuth 2.0 redirect from Upstox after user authorization.
 * Upstox redirects here with ?code=XXXXX after successful login.
 *
 * Route: /upstox/callback
 */
import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getUpstoxService } from '../api/upstox/UpstoxMarketDataService'

type CallbackState = 'processing' | 'success' | 'error'

export default function UpstoxCallbackPage() {
  const [state, setState] = useState<CallbackState>('processing')
  const [message, setMessage] = useState('Exchanging authorization code…')
  const [userEmail, setUserEmail] = useState('')
  const navigate = useNavigate()

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const code  = params.get('code')
    const error = params.get('error')

    if (error) {
      setState('error')
      setMessage(`Upstox OAuth error: ${error} — ${params.get('error_description') ?? ''}`)
      return
    }

    if (!code) {
      setState('error')
      setMessage('No authorization code received. Please try again.')
      return
    }

    // Exchange code for token
    const svc = getUpstoxService()
    svc.handleOAuthCallback(code)
      .then((session) => {
        setState('success')
        setUserEmail(session.userEmail)
        setMessage('Successfully connected to Upstox.')
        // Redirect to settings after 2 seconds
        setTimeout(() => navigate('/settings'), 2000)
      })
      .catch((err: Error) => {
        setState('error')
        setMessage(`Token exchange failed: ${err.message}`)
      })
  }, [navigate])

  return (
    <div className="min-h-screen bg-surface-950 flex items-center justify-center">
      <div className="max-w-sm w-full panel p-6 space-y-4">
        {/* Upstox Brand */}
        <div className="flex items-center gap-3 pb-3 border-b border-surface-600">
          <div className="w-8 h-8 bg-[#5367ff] rounded-md flex items-center justify-center">
            <span className="text-white text-sm font-bold">U</span>
          </div>
          <div>
            <div className="text-sm font-semibold text-surface-100">Upstox API v2</div>
            <div className="text-2xs text-surface-500">OAuth 2.0 Callback</div>
          </div>
        </div>

        {/* Status */}
        <div className="flex items-center gap-3">
          {state === 'processing' && (
            <div className="w-5 h-5 border-2 border-primary border-t-transparent rounded-full animate-spin flex-shrink-0" />
          )}
          {state === 'success' && (
            <div className="w-5 h-5 bg-success/20 border border-success/40 rounded-full flex items-center justify-center flex-shrink-0">
              <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                <path d="M2 5l2 2 4-4" stroke="#3fb950" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </div>
          )}
          {state === 'error' && (
            <div className="w-5 h-5 bg-danger/20 border border-danger/40 rounded-full flex items-center justify-center flex-shrink-0">
              <span className="text-danger text-xs font-bold">!</span>
            </div>
          )}
          <div>
            <div className={`text-sm font-medium ${
              state === 'success' ? 'text-success' :
              state === 'error'   ? 'text-danger'  : 'text-surface-200'
            }`}>
              {state === 'processing' ? 'Authenticating…' :
               state === 'success'    ? 'Connected' : 'Failed'}
            </div>
            <div className="text-xs text-surface-500">{message}</div>
          </div>
        </div>

        {state === 'success' && userEmail && (
          <div className="bg-success/10 border border-success/20 rounded p-3">
            <div className="text-xs text-surface-300">
              Authenticated as <span className="text-success font-medium">{userEmail}</span>
            </div>
            <div className="text-2xs text-surface-500 mt-0.5">Redirecting to Settings…</div>
          </div>
        )}

        {state === 'error' && (
          <button
            id="upstox-callback-retry"
            onClick={() => navigate('/settings')}
            className="w-full btn-secondary py-2 text-sm"
          >
            Back to Settings
          </button>
        )}
      </div>
    </div>
  )
}
