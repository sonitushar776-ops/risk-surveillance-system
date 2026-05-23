import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import type { LoginResponse } from '../types'

// Demo credentials
const DEMO_USERS = [
  { email: 'admin@rss.in', password: 'Admin@2025', role: 'admin', full_name: 'System Administrator' },
  { email: 'analyst@rss.in', password: 'Analyst@2025', role: 'risk_analyst', full_name: 'Risk Analyst' },
  { email: 'compliance@rss.in', password: 'Compliance@2025', role: 'compliance_officer', full_name: 'Compliance Officer' },
  { email: 'operator@rss.in', password: 'Operator@2025', role: 'broker_operator', full_name: 'Broker Operator' },
]

export default function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const { login } = useAuth()
  const navigate = useNavigate()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setIsLoading(true)

    await new Promise(r => setTimeout(r, 600)) // Simulate network

    const user = DEMO_USERS.find(u => u.email === email && u.password === password)
    if (!user) {
      setError('Invalid credentials. Check the demo credentials below.')
      setIsLoading(false)
      return
    }

    const response: LoginResponse = {
      access_token: `eyJhbGciOiJSUzI1NiJ9.demo.${btoa(JSON.stringify({ uid: crypto.randomUUID(), role: user.role }))}`,
      refresh_token: `rt_${crypto.randomUUID().replace(/-/g, '')}`,
      expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
      user: {
        id: crypto.randomUUID(),
        email: user.email,
        full_name: user.full_name,
        role: user.role as any,
        is_active: true,
        created_at: new Date().toISOString(),
      },
    }

    login(response)
    navigate('/dashboard')
  }

  const fillDemo = (userIdx: number) => {
    setEmail(DEMO_USERS[userIdx].email)
    setPassword(DEMO_USERS[userIdx].password)
    setError('')
  }

  return (
    <div className="min-h-screen bg-surface-950 flex flex-col">
      {/* Top bar */}
      <div className="h-10 bg-surface-800 border-b border-surface-600 flex items-center px-6 gap-3">
        <div className="flex gap-1.5 items-center">
          <div className="w-1.5 h-1.5 rounded-full bg-danger" />
          <div className="w-1.5 h-1.5 rounded-full bg-warning" />
          <div className="w-1.5 h-1.5 rounded-full bg-success" />
        </div>
        <span className="text-2xs text-surface-500 font-mono ml-2">RSS — Risk Surveillance System v1.0.0</span>
        <div className="ml-auto flex items-center gap-2">
          <div className="live-dot" />
          <span className="text-2xs text-surface-500">System Online</span>
        </div>
      </div>

      <div className="flex-1 flex">
        {/* Left brand panel */}
        <div className="hidden lg:flex flex-col justify-between w-[420px] bg-surface-800 border-r border-surface-600 p-8">
          <div>
            <div className="flex items-center gap-2 mb-10">
              <div className="w-6 h-6 bg-primary rounded-sm flex items-center justify-center">
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                  <path d="M2 10L5 7L8 9L12 4" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              </div>
              <span className="text-sm font-semibold text-surface-100">RSS Platform</span>
            </div>

            <h1 className="text-2xl font-semibold text-surface-100 leading-tight mb-2">
              Real-Time Broker Risk<br />& Surveillance System
            </h1>
            <p className="text-sm text-surface-400 leading-relaxed mt-3">
              Institutional-grade trading risk monitoring, compliance surveillance, and infrastructure health management.
            </p>

            <div className="mt-8 space-y-3">
              {[
                'Real-time risk exposure monitoring',
                'Trade surveillance & pattern detection',
                'Tamper-proof cryptographic audit logs',
                'Multi-broker RBAC access control',
                'Live infrastructure health tracking',
              ].map((item, i) => (
                <div key={i} className="flex items-center gap-2.5">
                  <div className="w-1 h-1 rounded-full bg-primary flex-shrink-0" />
                  <span className="text-sm text-surface-400">{item}</span>
                </div>
              ))}
            </div>
          </div>

          {/* System status strip */}
          <div className="border border-surface-600 rounded p-3 space-y-2">
            <div className="text-2xs font-semibold text-surface-500 uppercase tracking-wider mb-2">System Status</div>
            {[
              { label: 'Risk Engine', status: 'healthy' },
              { label: 'Surveillance', status: 'healthy' },
              { label: 'Audit Service', status: 'healthy' },
              { label: 'Kafka Cluster', status: 'healthy' },
              { label: 'PostgreSQL', status: 'healthy' },
            ].map(s => (
              <div key={s.label} className="flex items-center justify-between">
                <span className="text-xs text-surface-400">{s.label}</span>
                <div className="flex items-center gap-1.5">
                  <div className={`infra-status-dot infra-status-${s.status}`} />
                  <span className="text-2xs text-success capitalize">{s.status}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Login form */}
        <div className="flex-1 flex items-center justify-center p-8">
          <div className="w-full max-w-sm">
            <div className="mb-8">
              <h2 className="text-xl font-semibold text-surface-100">Sign in</h2>
              <p className="text-sm text-surface-400 mt-1">Access the surveillance platform</p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="form-label" htmlFor="email">Email address</label>
                <input
                  id="email"
                  type="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  className="form-input"
                  placeholder="you@domain.in"
                  autoComplete="email"
                  required
                />
              </div>

              <div>
                <label className="form-label" htmlFor="password">Password</label>
                <input
                  id="password"
                  type="password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  className="form-input"
                  placeholder="••••••••••"
                  autoComplete="current-password"
                  required
                />
              </div>

              {error && (
                <div className="bg-danger/10 border border-danger/30 rounded px-3 py-2">
                  <p className="text-xs text-danger">{error}</p>
                </div>
              )}

              <button
                id="login-submit"
                type="submit"
                disabled={isLoading}
                className="w-full btn-primary py-2.5 text-sm rounded"
              >
                {isLoading ? (
                  <span className="flex items-center justify-center gap-2">
                    <svg className="animate-spin w-3.5 h-3.5" viewBox="0 0 24 24" fill="none">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                    </svg>
                    Authenticating…
                  </span>
                ) : 'Sign in'}
              </button>
            </form>

            {/* Demo credentials */}
            <div className="mt-6 border border-surface-600 rounded overflow-hidden">
              <div className="px-3 py-2 bg-surface-700 border-b border-surface-600">
                <span className="text-2xs font-semibold text-surface-400 uppercase tracking-wider">Demo Credentials</span>
              </div>
              <div className="divide-y divide-surface-700">
                {DEMO_USERS.map((u, i) => (
                  <button
                    key={u.email}
                    id={`demo-login-${u.role}`}
                    type="button"
                    onClick={() => fillDemo(i)}
                    className="w-full flex items-center justify-between px-3 py-2 hover:bg-surface-700 transition-colors text-left"
                  >
                    <div>
                      <div className="text-xs text-surface-200 font-medium">{u.full_name}</div>
                      <div className="text-2xs text-surface-500 font-mono">{u.email}</div>
                    </div>
                    <span className="text-2xs text-surface-500 uppercase tracking-wider">
                      {u.role.replace('_', ' ')}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <p className="text-center text-2xs text-surface-600 mt-4">
              RSS Platform — Confidential. Authorized access only.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
