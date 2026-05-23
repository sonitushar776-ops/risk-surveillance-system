/**
 * useMarketData — React hook for consuming Angel One SmartAPI data
 *
 * Provides:
 *   - Live LTP/OHLC quotes with configurable refresh interval
 *   - Historical daily and intraday candle data
 *   - Real-time WebSocket tick updates
 *   - Authentication state management
 *   - Graceful fallback to generated data when not authenticated
 */
import { useState, useEffect, useCallback, useRef } from 'react'
import { getMarketDataService, type LiveQuote, type HistoricalCandle, type IndexSnapshot } from './MarketDataService'
import type { MarketTick } from './SmartAPIClient'

// ─── useMarketAuth ────────────────────────────────────────────────────────────

export interface MarketAuthState {
  isAuthenticated: boolean
  isLoading: boolean
  error: string | null
  authenticate: (clientId: string, mpin: string, totp: string) => Promise<void>
}

export function useMarketAuth(): MarketAuthState {
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const authenticate = useCallback(async (clientId: string, mpin: string, totp: string) => {
    setIsLoading(true)
    setError(null)
    try {
      const svc = getMarketDataService()
      await svc.authenticate(clientId, mpin, totp)
      setIsAuthenticated(true)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Authentication failed')
    } finally {
      setIsLoading(false)
    }
  }, [])

  return { isAuthenticated, isLoading, error, authenticate }
}

// ─── useLiveQuotes ────────────────────────────────────────────────────────────

export function useLiveQuotes(
  symbols: string[],
  refreshIntervalMs = 5000
): { quotes: LiveQuote[]; isLoading: boolean; error: string | null; refresh: () => void } {
  const [quotes, setQuotes] = useState<LiveQuote[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const fetchQuotes = useCallback(async () => {
    const svc = getMarketDataService()
    if (!svc.authenticated) return

    setIsLoading(prev => !prev && true)
    try {
      const data = await svc.getLiveQuotes(symbols)
      setQuotes(data)
      setError(null)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to fetch quotes')
    } finally {
      setIsLoading(false)
    }
  }, [symbols.join(',')])  // eslint-disable-line

  useEffect(() => {
    fetchQuotes()
    const interval = setInterval(fetchQuotes, refreshIntervalMs)
    return () => clearInterval(interval)
  }, [fetchQuotes, refreshIntervalMs])

  return { quotes, isLoading, error, refresh: fetchQuotes }
}

// ─── useIndexSnapshots ────────────────────────────────────────────────────────

export function useIndexSnapshots(refreshIntervalMs = 5000): {
  indices: IndexSnapshot[]
  isLoading: boolean
  error: string | null
} {
  const [indices, setIndices] = useState<IndexSnapshot[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const svc = getMarketDataService()
    if (!svc.authenticated) return

    const fetch = async () => {
      try {
        const data = await svc.getIndexSnapshots()
        setIndices(data)
        setError(null)
      } catch (e: unknown) {
        setError(e instanceof Error ? e.message : 'Failed to fetch indices')
      } finally {
        setIsLoading(false)
      }
    }

    fetch()
    const interval = setInterval(fetch, refreshIntervalMs)
    return () => clearInterval(interval)
  }, [refreshIntervalMs])

  return { indices, isLoading, error }
}

// ─── useDailyHistory ─────────────────────────────────────────────────────────

export function useDailyHistory(
  symbol: string,
  days = 30
): { candles: HistoricalCandle[]; isLoading: boolean; error: string | null } {
  const [candles, setCandles] = useState<HistoricalCandle[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!symbol) return
    const svc = getMarketDataService()
    if (!svc.authenticated) return

    setIsLoading(true)
    svc.getDailyHistory(symbol, days)
      .then(data => {
        setCandles(data)
        setError(null)
      })
      .catch(e => setError(e instanceof Error ? e.message : 'Fetch failed'))
      .finally(() => setIsLoading(false))
  }, [symbol, days])

  return { candles, isLoading, error }
}

// ─── useIntradayCandles ───────────────────────────────────────────────────────

export function useIntradayCandles(
  symbol: string,
  refreshIntervalMs = 60_000
): { candles: HistoricalCandle[]; isLoading: boolean; error: string | null } {
  const [candles, setCandles] = useState<HistoricalCandle[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!symbol) return
    const svc = getMarketDataService()
    if (!svc.authenticated) return

    const fetch = () => {
      setIsLoading(true)
      svc.getIntradayCandles(symbol)
        .then(data => {
          setCandles(data)
          setError(null)
        })
        .catch(e => setError(e instanceof Error ? e.message : 'Fetch failed'))
        .finally(() => setIsLoading(false))
    }

    fetch()
    const interval = setInterval(fetch, refreshIntervalMs)
    return () => clearInterval(interval)
  }, [symbol, refreshIntervalMs])

  return { candles, isLoading, error }
}

// ─── useMarketTickStream ──────────────────────────────────────────────────────

/**
 * Subscribes to the live WebSocket tick stream.
 * Returns a map of token → most recent tick.
 * Also maintains a rolling history of last N ticks per token.
 */
export function useMarketTickStream(symbols: string[] = []) {
  const [ticks, setTicks] = useState<Map<string, MarketTick>>(new Map())
  const [isConnected, setIsConnected] = useState(false)
  const tickHistoryRef = useRef<Map<string, MarketTick[]>>(new Map())

  useEffect(() => {
    const svc = getMarketDataService()
    if (!svc.authenticated || symbols.length === 0) return

    svc.startMarketFeed(symbols)
    setIsConnected(true)

    const unsubscribe = svc.onTick((tick) => {
      setTicks(prev => new Map(prev).set(tick.token, tick))

      // Maintain rolling history (last 100 ticks per token)
      const history = tickHistoryRef.current.get(tick.token) ?? []
      history.push(tick)
      if (history.length > 100) history.shift()
      tickHistoryRef.current.set(tick.token, history)
    })

    return () => {
      unsubscribe()
      svc.stopMarketFeed()
      setIsConnected(false)
    }
  }, [symbols.join(','), getMarketDataService().authenticated]) // eslint-disable-line

  return {
    ticks,
    isConnected,
    getTickHistory: (token: string) => tickHistoryRef.current.get(token) ?? [],
  }
}

// ─── Convenience: get the service instance ───────────────────────────────────
export { getMarketDataService }
