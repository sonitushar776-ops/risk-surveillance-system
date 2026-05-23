/// <reference types="vite/client" />
/**
 * Upstox Market Data Service
 * ===========================
 * Domain-level service wrapping UpstoxClient.
 * Handles caching, data normalization, and the OAuth callback flow.
 * Integrates with the unified BrokerDataProvider.
 */

import {
  UpstoxClient,
  NSE_INSTRUMENT_KEYS,
  type UpstoxCandle,
  type UpstoxInterval,
  type UpstoxMarketTick,
  type UpstoxSession,
} from './UpstoxClient'
import type { LiveQuote, HistoricalCandle } from '../angelone/MarketDataService'

// ─── Cache ────────────────────────────────────────────────────────────────────

class UpstoxCache {
  private store = new Map<string, { data: unknown; expiresAt: number }>()

  get<T>(key: string): T | null {
    const e = this.store.get(key)
    if (!e || Date.now() > e.expiresAt) { this.store.delete(key); return null }
    return e.data as T
  }
  set<T>(key: string, data: T, ttlMs: number) {
    this.store.set(key, { data, expiresAt: Date.now() + ttlMs })
  }
}

// ─── UpstoxMarketDataService ──────────────────────────────────────────────────

export class UpstoxMarketDataService {
  readonly client: UpstoxClient
  private cache = new UpstoxCache()
  private wsCleanup: (() => void) | null = null
  private onTickCallbacks: Array<(tick: UpstoxMarketTick) => void> = []

  /** Default NSE symbols monitored by the platform */
  static readonly DEFAULT_SYMBOLS = [
    'NIFTY 50', 'NIFTY BANK', 'RELIANCE', 'HDFCBANK', 'INFY',
    'TCS', 'ICICIBANK', 'AXISBANK', 'SBIN', 'BAJFINANCE',
    'TATAMOTORS', 'WIPRO', 'LT', 'MARUTI', 'TATASTEEL',
    'BHARTIARTL', 'HINDUNILVR', 'ITC', 'ONGC', 'SUNPHARMA',
  ]

  constructor() {
    const credentials = {
      clientId:    import.meta.env.VITE_UPSTOX_CLIENT_ID ?? '',
      clientSecret: import.meta.env.VITE_UPSTOX_CLIENT_SECRET ?? '',
      redirectUri: import.meta.env.VITE_UPSTOX_REDIRECT_URI ?? `${window.location.origin}/upstox/callback`,
    }
    this.client = new UpstoxClient(credentials)

    // Try to restore existing session from localStorage
    this.client.restoreSession()
  }

  get isAuthenticated(): boolean {
    return this.client.isAuthenticated
  }

  get session(): UpstoxSession | null {
    return this.client.activeSession
  }

  // ─── OAuth flow helpers ─────────────────────────────────────────────────────

  /**
   * Redirects the user to the Upstox OAuth login page.
   * After login, Upstox redirects back to VITE_UPSTOX_REDIRECT_URI with ?code=
   */
  initiateOAuthLogin(state?: string) {
    const url = this.client.getAuthUrl(state)
    window.location.href = url
  }

  /**
   * Handles the OAuth callback. Call this from the /upstox/callback route
   * with the URL's ?code= query parameter.
   */
  async handleOAuthCallback(code: string): Promise<UpstoxSession> {
    return this.client.exchangeCodeForToken(code)
  }

  logout() {
    this.client.clearSession()
    this.stopMarketFeed()
  }

  // ─── Live Quotes ───────────────────────────────────────────────────────────

  /**
   * Returns live OHLC quotes normalized to LiveQuote type (same as Angel One adapter).
   */
  async getLiveQuotes(symbols: string[]): Promise<LiveQuote[]> {
    const cacheKey = `up:quotes:${symbols.join(',')}`
    const cached = this.cache.get<LiveQuote[]>(cacheKey)
    if (cached) return cached

    const keys = symbols.filter(s => NSE_INSTRUMENT_KEYS[s]).map(s => NSE_INSTRUMENT_KEYS[s])
    if (keys.length === 0) return []

    const rawQuotes = await this.client.getOHLCQuotes(keys)

    const quotes: LiveQuote[] = Object.entries(rawQuotes).map(([instrumentKey, rawQ]) => {
      const q = rawQ as any
      // Find symbol from key
      const symbol = Object.keys(NSE_INSTRUMENT_KEYS).find(s => NSE_INSTRUMENT_KEYS[s] === instrumentKey)
        ?? instrumentKey

      const ltp    = q.lastPrice ?? q.last_price ?? 0
      const open   = q.ohlc?.open   ?? q.open ?? 0
      const high   = q.ohlc?.high   ?? q.high ?? 0
      const low    = q.ohlc?.low    ?? q.low ?? 0
      const close  = q.closePrice ?? q.ohlc?.close  ?? q.close_price ?? 0

      return {
        symbol,
        token: instrumentKey,
        exchange: 'NSE',
        ltp,
        open,
        high,
        low,
        close,
        change: ltp - close,
        changePct: close > 0 ? ((ltp - close) / close) * 100 : 0,
        volume: q.volume ?? 0,
        updatedAt: new Date(),
      }
    })

    this.cache.set(cacheKey, quotes, 5_000)
    return quotes
  }

  // ─── Historical Data ───────────────────────────────────────────────────────

  /**
   * Daily candles for last N days, normalized to HistoricalCandle type.
   */
  async getDailyHistory(symbol: string, days = 30): Promise<HistoricalCandle[]> {
    const cacheKey = `up:daily:${symbol}:${days}`
    const cached = this.cache.get<HistoricalCandle[]>(cacheKey)
    if (cached) return cached

    const key = NSE_INSTRUMENT_KEYS[symbol]
    if (!key) throw new Error(`Unknown symbol for Upstox: ${symbol}`)

    const candles = await this.client.getDailyCandles(key, days)
    const result = candles.map(normalizeCandle)

    this.cache.set(cacheKey, result, 5 * 60_000)
    return result
  }

  /**
   * Intraday candles (1 minute or 30 minute) for today.
   */
  async getIntradayCandles(symbol: string, interval: '1minute' | '30minute' = '1minute'): Promise<HistoricalCandle[]> {
    const cacheKey = `up:intraday:${symbol}:${interval}`
    const cached = this.cache.get<HistoricalCandle[]>(cacheKey)
    if (cached) return cached

    const key = NSE_INSTRUMENT_KEYS[symbol]
    if (!key) throw new Error(`Unknown symbol for Upstox: ${symbol}`)

    const candles = await this.client.getIntradayCandles(key, interval)
    const result = candles.map(normalizeCandle)

    this.cache.set(cacheKey, result, 60_000)
    return result
  }

  /**
   * Custom interval candles for a date range.
   */
  async getHistoricalCandles(
    symbol: string,
    interval: UpstoxInterval,
    toDate: string,
    fromDate?: string
  ): Promise<HistoricalCandle[]> {
    const key = NSE_INSTRUMENT_KEYS[symbol]
    if (!key) throw new Error(`Unknown symbol for Upstox: ${symbol}`)

    const candles = await this.client.getHistoricalCandles(key, interval, toDate, fromDate)
    return candles.map(normalizeCandle)
  }

  // ─── Portfolio ─────────────────────────────────────────────────────────────

  async getHoldings() {
    return this.client.getHoldings()
  }

  async getPositions() {
    return this.client.getPositions()
  }

  async getFunds() {
    return this.client.getFunds()
  }

  // ─── WebSocket Feed ────────────────────────────────────────────────────────

  async startMarketFeed(symbols: string[] = UpstoxMarketDataService.DEFAULT_SYMBOLS) {
    const keys = symbols.filter(s => NSE_INSTRUMENT_KEYS[s]).map(s => NSE_INSTRUMENT_KEYS[s])
    if (keys.length === 0) return

    this.wsCleanup = await this.client.openMarketFeed(
      keys,
      'full',
      (tick) => {
        this.onTickCallbacks.forEach(cb => cb(tick))
      },
      (error) => {
        console.error('[UpstoxMarketDataService] WS error:', error)
      }
    )
  }

  stopMarketFeed() {
    this.wsCleanup?.()
    this.wsCleanup = null
  }

  onTick(callback: (tick: UpstoxMarketTick) => void): () => void {
    this.onTickCallbacks.push(callback)
    return () => {
      this.onTickCallbacks = this.onTickCallbacks.filter(cb => cb !== callback)
    }
  }
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function normalizeCandle(c: UpstoxCandle): HistoricalCandle {
  return {
    timestamp: c.timestamp,
    date: c.timestamp.slice(0, 10),
    open: c.open,
    high: c.high,
    low: c.low,
    close: c.close,
    volume: c.volume,
  }
}

// ─── Singleton ────────────────────────────────────────────────────────────────

let _upstoxInstance: UpstoxMarketDataService | null = null

export function getUpstoxService(): UpstoxMarketDataService {
  if (!_upstoxInstance) _upstoxInstance = new UpstoxMarketDataService()
  return _upstoxInstance
}
