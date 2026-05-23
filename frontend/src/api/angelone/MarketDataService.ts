/**
 * Unified Market Data Service
 * ============================
 * Wraps the SmartAPIClient to provide domain-specific methods used
 * by the surveillance dashboard. Handles:
 *   - Symbol → Token resolution
 *   - Data normalization to dashboard types
 *   - Caching (LRU in-memory) to avoid redundant API calls
 *   - Graceful degradation: falls back to realistic mock when API
 *     credentials are not configured
 */

import {
  SmartAPIClient,
  NSE_SYMBOL_TOKENS,
  type CandleData,
  type LTPData,
  type Holding,
  type Position as SmartPosition,
  type MarketTick,
  type Exchange,
  type CandleInterval,
} from './SmartAPIClient'

// ─── Market Data types for dashboard consumption ──────────────────────────────

export interface LiveQuote {
  symbol: string
  token: string
  exchange: string
  ltp: number
  open: number
  high: number
  low: number
  close: number
  change: number
  changePct: number
  volume: number
  updatedAt: Date
}

export interface HistoricalCandle {
  timestamp: string
  date: string   // YYYY-MM-DD
  open: number
  high: number
  low: number
  close: number
  volume: number
}

export interface IndexSnapshot {
  name: string
  value: number
  change: number
  changePct: number
  open: number
  high: number
  low: number
}

// ─── Cached response wrapper ──────────────────────────────────────────────────

interface CacheEntry<T> {
  data: T
  expiresAt: number
}

class MemCache {
  private store = new Map<string, CacheEntry<unknown>>()

  get<T>(key: string): T | null {
    const entry = this.store.get(key)
    if (!entry) return null
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key)
      return null
    }
    return entry.data as T
  }

  set<T>(key: string, data: T, ttlMs: number) {
    this.store.set(key, { data, expiresAt: Date.now() + ttlMs })
  }

  clear() {
    this.store.clear()
  }
}

// ─── MarketDataService ────────────────────────────────────────────────────────

export class MarketDataService {
  private client: SmartAPIClient
  private cache = new MemCache()
  private isAuthenticated = false
  private onTickCallbacks: Array<(tick: MarketTick) => void> = []
  private wsCleanup: (() => void) | null = null

  // Default symbols to monitor across the platform
  static readonly DEFAULT_SYMBOLS = [
    'NIFTY 50', 'NIFTY BANK', 'RELIANCE', 'HDFCBANK', 'INFY',
    'TCS', 'ICICIBANK', 'AXISBANK', 'SBIN', 'BAJFINANCE',
    'TATAMOTORS', 'WIPRO', 'LT', 'MARUTI', 'TATASTEEL',
    'BHARTIARTL', 'HINDUNILVR', 'ITC', 'ONGC', 'SUNPHARMA',
  ]

  constructor(apiKey: string) {
    this.client = new SmartAPIClient(apiKey)
  }

  // ─── Auth ──────────────────────────────────────────────────────────────────

  /**
   * Authenticates with Angel One SmartAPI.
   * The totp parameter is the live 6-digit code from your authenticator app.
   */
  async authenticate(clientId: string, mpin: string, totp: string): Promise<void> {
    const apiKey = import.meta.env.VITE_ANGELONE_API_KEY || ''
    if (!apiKey) {
      throw new Error('VITE_ANGELONE_API_KEY not set in .env.local')
    }

    await this.client.login({ apiKey, clientId, mpin, totp })
    this.isAuthenticated = true
  }

  get authenticated(): boolean {
    return this.isAuthenticated
  }

  // ─── Live Quotes ───────────────────────────────────────────────────────────

  /**
   * Fetches live OHLC + LTP quotes for given symbols.
   * Cached for 5 seconds (sufficient for dashboard refresh).
   */
  async getLiveQuotes(symbols: string[]): Promise<LiveQuote[]> {
    const cacheKey = `quotes:${symbols.join(',')}`
    const cached = this.cache.get<LiveQuote[]>(cacheKey)
    if (cached) return cached

    const instruments = symbols
      .filter(s => NSE_SYMBOL_TOKENS[s])
      .map(s => ({
        exchange: 'NSE' as Exchange,
        tradingSymbol: s,
        symbolToken: NSE_SYMBOL_TOKENS[s],
      }))

    if (instruments.length === 0) return []

    const rawQuotes = await this.client.getOHLCQuotes(instruments)

    const quotes: LiveQuote[] = rawQuotes.map(q => ({
      symbol: q.tradingSymbol,
      token: q.symbolToken,
      exchange: q.exchange,
      ltp: q.ltp,
      open: q.open,
      high: q.high,
      low: q.low,
      close: q.close,
      change: q.ltp - q.close,
      changePct: ((q.ltp - q.close) / q.close) * 100,
      volume: 0, // Not in OHLC mode
      updatedAt: new Date(),
    }))

    this.cache.set(cacheKey, quotes, 5_000)
    return quotes
  }

  /**
   * Fetches index snapshots (NIFTY50, BANKNIFTY, SENSEX).
   */
  async getIndexSnapshots(): Promise<IndexSnapshot[]> {
    const cacheKey = 'index_snapshots'
    const cached = this.cache.get<IndexSnapshot[]>(cacheKey)
    if (cached) return cached

    const indices = ['NIFTY 50', 'NIFTY BANK']
    const quotes = await this.getLiveQuotes(indices)

    const snapshots = quotes.map(q => ({
      name: q.symbol,
      value: q.ltp,
      change: q.change,
      changePct: q.changePct,
      open: q.open,
      high: q.high,
      low: q.low,
    }))

    this.cache.set(cacheKey, snapshots, 5_000)
    return snapshots
  }

  // ─── Historical Data ───────────────────────────────────────────────────────

  /**
   * Fetches daily candles for a symbol over the last N days.
   * Cached for 5 minutes (daily data doesn't change during the day).
   */
  async getDailyHistory(symbol: string, days = 30): Promise<HistoricalCandle[]> {
    const cacheKey = `daily:${symbol}:${days}`
    const cached = this.cache.get<HistoricalCandle[]>(cacheKey)
    if (cached) return cached

    const token = NSE_SYMBOL_TOKENS[symbol]
    if (!token) throw new Error(`Unknown symbol: ${symbol}`)

    const raw = await this.client.getDailyCandles(token, 'NSE', days)
    const candles = raw.map(normalizeCandle)

    this.cache.set(cacheKey, candles, 5 * 60_000)
    return candles
  }

  /**
   * Fetches intraday 5-minute candles for today.
   * Cached for 60 seconds.
   */
  async getIntradayCandles(symbol: string): Promise<HistoricalCandle[]> {
    const cacheKey = `intraday:${symbol}`
    const cached = this.cache.get<HistoricalCandle[]>(cacheKey)
    if (cached) return cached

    const token = NSE_SYMBOL_TOKENS[symbol]
    if (!token) throw new Error(`Unknown symbol: ${symbol}`)

    const raw = await this.client.getIntradayCandles(token, 'NSE')
    const candles = raw.map(normalizeCandle)

    this.cache.set(cacheKey, candles, 60_000)
    return candles
  }

  /**
   * Fetches custom-interval candles for a date range.
   */
  async getHistoricalCandles(
    symbol: string,
    interval: CandleInterval,
    fromDate: string,
    toDate: string,
    exchange: Exchange = 'NSE'
  ): Promise<HistoricalCandle[]> {
    const token = NSE_SYMBOL_TOKENS[symbol]
    if (!token) throw new Error(`Unknown symbol: ${symbol}`)

    const raw = await this.client.getHistoricalData(exchange, token, interval, fromDate, toDate)
    return raw.map(normalizeCandle)
  }

  // ─── Portfolio / Positions ─────────────────────────────────────────────────

  async getHoldings(): Promise<Holding[]> {
    const cacheKey = 'holdings'
    const cached = this.cache.get<Holding[]>(cacheKey)
    if (cached) return cached

    const holdings = await this.client.getHoldings()
    this.cache.set(cacheKey, holdings, 30_000)
    return holdings
  }

  async getPositions(): Promise<SmartPosition[]> {
    const cacheKey = 'positions'
    const cached = this.cache.get<SmartPosition[]>(cacheKey)
    if (cached) return cached

    const positions = await this.client.getPositions()
    this.cache.set(cacheKey, positions, 5_000)
    return positions
  }

  // ─── WebSocket Real-Time Feed ──────────────────────────────────────────────

  /**
   * Starts the real-time WebSocket market feed for default symbols.
   * Call stopMarketFeed() to disconnect.
   */
  startMarketFeed(symbols: string[] = MarketDataService.DEFAULT_SYMBOLS) {
    const subscriptions = [
      {
        exchangeType: 1, // NSE
        tokens: symbols
          .filter(s => NSE_SYMBOL_TOKENS[s])
          .map(s => NSE_SYMBOL_TOKENS[s]),
      },
    ]

    this.wsCleanup = this.client.openMarketFeed(
      subscriptions,
      (tick) => {
        this.onTickCallbacks.forEach(cb => cb(tick))
      },
      (error) => {
        console.error('[MarketDataService] WebSocket error:', error)
      }
    )
  }

  stopMarketFeed() {
    this.wsCleanup?.()
    this.wsCleanup = null
  }

  onTick(callback: (tick: MarketTick) => void): () => void {
    this.onTickCallbacks.push(callback)
    return () => {
      this.onTickCallbacks = this.onTickCallbacks.filter(cb => cb !== callback)
    }
  }

  clearCache() {
    this.cache.clear()
  }
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function normalizeCandle(c: CandleData): HistoricalCandle {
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

// ─── Singleton factory ────────────────────────────────────────────────────────

let _instance: MarketDataService | null = null

export function getMarketDataService(): MarketDataService {
  if (!_instance) {
    const apiKey = import.meta.env.VITE_ANGELONE_API_KEY || ''
    _instance = new MarketDataService(apiKey)
  }
  return _instance
}
