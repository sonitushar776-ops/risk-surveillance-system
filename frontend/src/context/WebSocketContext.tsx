import React, { createContext, useContext, useEffect, useRef, useState, useCallback, type ReactNode } from 'react'
import type { WebSocketMessage, Alert, RiskSummary, InfrastructureMetric, SuspiciousActivity } from '../types'
import { useAuth } from './AuthContext'

// Simulated WebSocket for development (generates realistic push events)
class SimulatedWebSocket extends EventTarget {
  private interval: ReturnType<typeof setInterval> | null = null
  readyState = 1 // OPEN

  constructor(private onMessage: (msg: WebSocketMessage) => void) {
    super()
    this.start()
  }

  private start() {
    // Simulate server push events every 2-5 seconds
    this.interval = setInterval(() => {
      const roll = Math.random()
      if (roll < 0.4) {
        // Risk score update
        this.onMessage({
          type: 'risk_update',
          ts: new Date().toISOString(),
          payload: {
            trader_code: `TRD${String(Math.floor(Math.random() * 20) + 1).padStart(4, '0')}`,
            risk_score: Math.random() * 100,
            daily_pnl: (Math.random() - 0.5) * 3_000_000,
            gross_exposure: Math.random() * 40_000_000,
          } satisfies Partial<RiskSummary>,
        })
      } else if (roll < 0.6) {
        // New alert
        const severities = ['low', 'medium', 'critical'] as const
        const sev = severities[Math.floor(Math.random() * 3)]
        this.onMessage({
          type: 'alert',
          ts: new Date().toISOString(),
          payload: {
            id: crypto.randomUUID(),
            severity: sev,
            status: 'open',
            title: sev === 'critical'
              ? `CRITICAL: Margin breach detected — TRD${String(Math.floor(Math.random() * 20) + 1).padStart(4, '0')}`
              : sev === 'medium'
              ? `Warning: Abnormal volume pattern on ${['NIFTY50', 'BANKNIFTY', 'RELIANCE', 'HDFC'][Math.floor(Math.random() * 4)]}`
              : `Notice: Latency spike on NSE gateway`,
            description: 'Live event from surveillance engine',
            category: sev === 'critical' ? 'MARGIN_CALL' : 'SURVEILLANCE',
            source_service: 'risk-engine-service',
            triggered_at: new Date().toISOString(),
            created_at: new Date().toISOString(),
            payload: {},
            signature: 'live-sig',
          } satisfies Partial<Alert>,
        })
      } else if (roll < 0.8) {
        // Infrastructure metric
        this.onMessage({
          type: 'metric',
          ts: new Date().toISOString(),
          payload: {
            component: ['database', 'kafka', 'redis', 'api_gateway'][Math.floor(Math.random() * 4)],
            status: Math.random() > 0.15 ? 'healthy' : 'degraded',
            cpu_percent: Math.random() * 85,
            memory_percent: Math.random() * 78,
            latency_ms: Math.random() * 50,
          } satisfies Partial<InfrastructureMetric>,
        })
      } else {
        // Heartbeat
        this.onMessage({ type: 'heartbeat', ts: new Date().toISOString(), payload: {} })
      }
    }, 2500 + Math.random() * 2500)
  }

  close() {
    if (this.interval) clearInterval(this.interval)
    this.readyState = 3 // CLOSED
  }
}

interface WebSocketContextValue {
  isConnected: boolean
  lastAlert: Alert | null
  liveAlertCount: number
  recentEvents: WebSocketMessage[]
}

const WebSocketContext = createContext<WebSocketContextValue>({
  isConnected: false,
  lastAlert: null,
  liveAlertCount: 0,
  recentEvents: [],
})

export function WebSocketProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth()
  const wsRef = useRef<SimulatedWebSocket | null>(null)
  const [isConnected, setIsConnected] = useState(false)
  const [lastAlert, setLastAlert] = useState<Alert | null>(null)
  const [liveAlertCount, setLiveAlertCount] = useState(0)
  const [recentEvents, setRecentEvents] = useState<WebSocketMessage[]>([])

  const handleMessage = useCallback((msg: WebSocketMessage) => {
    setRecentEvents(prev => [msg, ...prev].slice(0, 50))

    if (msg.type === 'alert') {
      setLastAlert(msg.payload as Alert)
      setLiveAlertCount(c => c + 1)
    }
  }, [])

  useEffect(() => {
    if (!isAuthenticated) return

    const ws = new SimulatedWebSocket(handleMessage)
    wsRef.current = ws
    setIsConnected(true)

    return () => {
      ws.close()
      setIsConnected(false)
    }
  }, [isAuthenticated, handleMessage])

  return (
    <WebSocketContext.Provider value={{ isConnected, lastAlert, liveAlertCount, recentEvents }}>
      {children}
    </WebSocketContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useWebSocket() {
  return useContext(WebSocketContext)
}
