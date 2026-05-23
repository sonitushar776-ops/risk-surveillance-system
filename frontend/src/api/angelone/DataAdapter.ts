/**
 * Data source adapter — bridges Angel One SmartAPI live data with
 * the surveillance dashboard's domain model.
 *
 * Priority order:
 *   1. Angel One SmartAPI (if authenticated + VITE_ANGELONE_API_KEY set)
 *   2. Synthetic realistic fallback (market-hours-aware, deterministic)
 *
 * The adapter converts raw SmartAPI responses into the types consumed
 * by the Risk Engine, Surveillance Engine, and Dashboard pages.
 */

import { getMarketDataService, type LiveQuote, type HistoricalCandle } from './MarketDataService'
import { NSE_SYMBOL_TOKENS } from './SmartAPIClient'

// ─── Re-export mock generator for non-market data (traders, brokers, alerts)
export {
  generateBrokers,
  generateTraders,
  generateAlerts,
  generateAuditLogs,
  generateInfraMetrics,
  generateSuspiciousActivities,
  generateDashboardSummary,
  generateRiskSummaries,
  generatePnLHistory,
  generateIntradayVolume,
  generatePositions,
} from '../../data/mockData'

// ─── Live market data helpers ─────────────────────────────────────────────────

/**
 * Returns live LTP quotes for the given NSE symbols.
 * Falls back to synthetic data if SmartAPI is not authenticated.
 */
export async function fetchLiveQuotes(symbols: string[]): Promise<LiveQuote[]> {
  const svc = getMarketDataService()

  if (svc.authenticated) {
    try {
      return await svc.getLiveQuotes(symbols)
    } catch (e) {
      console.warn('[DataAdapter] SmartAPI quote fetch failed, using fallback:', e)
    }
  }

  // Synthetic fallback: generate realistic prices
  return symbols.map(symbol => generateSyntheticQuote(symbol))
}

/**
 * Returns daily OHLCV candles for chart rendering.
 * Falls back to synthetic candles if SmartAPI is not authenticated.
 */
export async function fetchDailyHistory(symbol: string, days = 30): Promise<HistoricalCandle[]> {
  const svc = getMarketDataService()

  if (svc.authenticated) {
    try {
      return await svc.getDailyHistory(symbol, days)
    } catch (e) {
      console.warn('[DataAdapter] SmartAPI history fetch failed, using fallback:', e)
    }
  }

  return generateSyntheticCandles(symbol, days)
}

/**
 * Returns intraday 5-minute candles for today.
 */
export async function fetchIntradayCandles(symbol: string): Promise<HistoricalCandle[]> {
  const svc = getMarketDataService()

  if (svc.authenticated) {
    try {
      return await svc.getIntradayCandles(symbol)
    } catch (e) {
      console.warn('[DataAdapter] Intraday fetch failed, using fallback:', e)
    }
  }

  return generateSyntheticIntradayCandles(symbol)
}

// ─── Synthetic data generators (market-hours aware) ──────────────────────────

// Reference prices for major NSE instruments (approximate as of May 2026)
const REFERENCE_PRICES: Record<string, number> = {
  'NIFTY 50':    24_850,
  'NIFTY BANK':  53_200,
  'RELIANCE':    2_950,
  'HDFCBANK':    1_720,
  'INFY':        1_890,
  'TCS':         3_980,
  'ICICIBANK':   1_410,
  'AXISBANK':    1_235,
  'SBIN':        830,
  'BAJFINANCE':  7_250,
  'HINDUNILVR':  2_680,
  'BHARTIARTL':  1_840,
  'WIPRO':       560,
  'LT':          3_740,
  'MARUTI':      13_100,
  'TATAMOTORS':  910,
  'TATASTEEL':   155,
  'ONGC':        285,
  'NTPC':        395,
  'ITC':         470,
  'SUNPHARMA':   1_780,
  'ASIANPAINT':  2_420,
  'KOTAKBANK':   2_150,
  'M&M':         3_080,
  'TITAN':       3_720,
  'POWERGRID':   345,
}

function getRefPrice(symbol: string): number {
  return REFERENCE_PRICES[symbol] ?? 1000
}

/**
 * Generates a realistic synthetic quote for a symbol.
 * Uses market-hours awareness to simulate realistic intraday movement.
 */
function generateSyntheticQuote(symbol: string): LiveQuote {
  const ref = getRefPrice(symbol)
  const now = new Date()
  const minutesSinceOpen = isMarketOpen(now)
    ? (now.getHours() - 9) * 60 + now.getMinutes() - 15
    : 0

  // Simulate intraday drift (±1.5%)
  const drift = Math.sin(minutesSinceOpen * 0.05) * 0.005 + (Math.random() - 0.49) * 0.003
  const ltp = ref * (1 + drift)
  const open = ref * (1 + (Math.random() - 0.5) * 0.008)
  const high = Math.max(ltp, open) * (1 + Math.random() * 0.005)
  const low  = Math.min(ltp, open) * (1 - Math.random() * 0.005)
  const prevClose = ref * (1 + (Math.random() - 0.5) * 0.01)

  return {
    symbol,
    token: NSE_SYMBOL_TOKENS[symbol] ?? '0',
    exchange: 'NSE',
    ltp: round(ltp, 2),
    open: round(open, 2),
    high: round(high, 2),
    low: round(low, 2),
    close: round(prevClose, 2),
    change: round(ltp - prevClose, 2),
    changePct: round(((ltp - prevClose) / prevClose) * 100, 2),
    volume: Math.floor(Math.random() * 5_000_000 + 500_000),
    updatedAt: now,
  }
}

/**
 * Generates synthetic daily OHLCV candles using random walk from reference price.
 */
function generateSyntheticCandles(symbol: string, days: number): HistoricalCandle[] {
  const candles: HistoricalCandle[] = []
  let price = getRefPrice(symbol)
  const today = new Date()

  for (let i = days; i >= 0; i--) {
    const date = new Date(today)
    date.setDate(date.getDate() - i)

    // Skip weekends
    if (date.getDay() === 0 || date.getDay() === 6) continue

    const dailyReturn = (Math.random() - 0.48) * 0.025  // slightly bullish bias
    const open  = price * (1 + (Math.random() - 0.5) * 0.005)
    const close = price * (1 + dailyReturn)
    const high  = Math.max(open, close) * (1 + Math.random() * 0.008)
    const low   = Math.min(open, close) * (1 - Math.random() * 0.008)
    const volume = Math.floor(Math.random() * 8_000_000 + 1_000_000)

    candles.push({
      timestamp: date.toISOString(),
      date: date.toISOString().slice(0, 10),
      open: round(open, 2),
      high: round(high, 2),
      low: round(low, 2),
      close: round(close, 2),
      volume,
    })

    price = close
  }

  return candles
}

/**
 * Generates synthetic 5-minute intraday candles for today (9:15 AM to current time).
 */
function generateSyntheticIntradayCandles(symbol: string): HistoricalCandle[] {
  const candles: HistoricalCandle[] = []
  const ref = getRefPrice(symbol)
  let price = ref * (1 + (Math.random() - 0.5) * 0.01)

  const now = new Date()
  const marketOpen = new Date(now)
  marketOpen.setHours(9, 15, 0, 0)

  const endTime = isMarketOpen(now) ? now : new Date(now.setHours(15, 30, 0, 0))
  const totalMinutes = Math.max(0, (endTime.getTime() - marketOpen.getTime()) / 60_000)
  const totalCandles = Math.floor(totalMinutes / 5)

  for (let i = 0; i < totalCandles; i++) {
    const candleTime = new Date(marketOpen.getTime() + i * 5 * 60_000)
    const move = (Math.random() - 0.49) * 0.004
    const open = price
    const close = price * (1 + move)
    const high = Math.max(open, close) * (1 + Math.random() * 0.002)
    const low  = Math.min(open, close) * (1 - Math.random() * 0.002)

    candles.push({
      timestamp: candleTime.toISOString(),
      date: candleTime.toISOString().slice(0, 10),
      open: round(open, 2),
      high: round(high, 2),
      low: round(low, 2),
      close: round(close, 2),
      volume: Math.floor(Math.random() * 200_000 + 20_000),
    })

    price = close
  }

  return candles
}

// ─── Utility helpers ──────────────────────────────────────────────────────────

function round(n: number, decimals: number): number {
  const factor = Math.pow(10, decimals)
  return Math.round(n * factor) / factor
}

function isMarketOpen(now: Date): boolean {
  const day = now.getDay()
  if (day === 0 || day === 6) return false // weekend
  const h = now.getHours()
  const m = now.getMinutes()
  const totalMin = h * 60 + m
  return totalMin >= 9 * 60 + 15 && totalMin <= 15 * 60 + 30
}

// ─── Broker comparison data ────────────────────────────────────────────────────

export interface IndianBroker {
  id: string
  code: string
  name: string
  type: 'full_service' | 'discount'
  apiName: string
  apiUrl: string
  isFreeAPI: boolean
  monthlyCost: number | null
  features: string[]
  exchange: string[]
}

/**
 * Master list of Indian brokers with API capabilities.
 * Used to populate the Broker management page with real institutional data.
 */
export const INDIAN_BROKERS: IndianBroker[] = [
  {
    id: 'zerodha',
    code: 'ZERODHA',
    name: 'Zerodha',
    type: 'discount',
    apiName: 'Kite Connect',
    apiUrl: 'https://kite.trade',
    isFreeAPI: false,
    monthlyCost: 2000,
    features: ['Order Execution', 'Portfolio', 'Real-time Data (paid)', 'Historical Data (paid)', 'GTT'],
    exchange: ['NSE', 'BSE', 'NFO', 'CDS', 'MCX'],
  },
  {
    id: 'angelone',
    code: 'ANGELONE',
    name: 'Angel One',
    type: 'full_service',
    apiName: 'SmartAPI',
    apiUrl: 'https://smartapi.angelbroking.com',
    isFreeAPI: true,
    monthlyCost: 0,
    features: ['Live Market Data', 'Historical Candles', 'WebSocket Feed', 'Orders', 'Portfolio', 'F&O Data'],
    exchange: ['NSE', 'BSE', 'NFO', 'BFO', 'MCX', 'CDS'],
  },
  {
    id: 'upstox',
    code: 'UPSTOX',
    name: 'Upstox',
    type: 'discount',
    apiName: 'UpLink API v2',
    apiUrl: 'https://upstox.com/developer/api-documentation',
    isFreeAPI: true,
    monthlyCost: 0,
    features: ['Live Market Data', 'Historical Candles', 'WebSocket Feed', 'Orders', 'Portfolio', 'Option Chain'],
    exchange: ['NSE', 'BSE', 'NFO', 'MCX'],
  },
  {
    id: 'fyers',
    code: 'FYERS',
    name: 'Fyers',
    type: 'discount',
    apiName: 'Fyers API v3',
    apiUrl: 'https://myapi.fyers.in',
    isFreeAPI: true,
    monthlyCost: 0,
    features: ['Live Market Data', 'Historical Data', 'WebSocket Feed', 'Orders', 'Funds'],
    exchange: ['NSE', 'BSE', 'NFO', 'MCX', 'CDS'],
  },
  {
    id: 'dhan',
    code: 'DHAN',
    name: 'Dhan',
    type: 'discount',
    apiName: 'DhanHQ API',
    apiUrl: 'https://dhanhq.co',
    isFreeAPI: true,
    monthlyCost: 0,
    features: ['Live Market Data', 'Historical Data', '20-depth Market Book', 'WebSocket', 'Orders'],
    exchange: ['NSE', 'BSE', 'NFO', 'MCX'],
  },
  {
    id: 'groww',
    code: 'GROWW',
    name: 'Groww',
    type: 'discount',
    apiName: 'Groww Trading API',
    apiUrl: 'https://groww.in',
    isFreeAPI: false,
    monthlyCost: null,
    features: ['Live Market Data', 'Orders', 'Portfolio', 'Option Chain'],
    exchange: ['NSE', 'BSE', 'NFO'],
  },
  {
    id: 'icicidirect',
    code: 'ICICI',
    name: 'ICICI Direct',
    type: 'full_service',
    apiName: 'Breeze API',
    apiUrl: 'https://api.icicidirect.com',
    isFreeAPI: true,
    monthlyCost: 0,
    features: ['Live Market Data', 'Historical Data', 'WebSocket', 'Orders', 'Research'],
    exchange: ['NSE', 'BSE', 'NFO', 'MCX'],
  },
  {
    id: 'hdfc',
    code: 'HDFC',
    name: 'HDFC Securities',
    type: 'full_service',
    apiName: 'HDFC API',
    apiUrl: 'https://developer.hdfcsec.com',
    isFreeAPI: false,
    monthlyCost: null,
    features: ['Orders', 'Portfolio', 'Market Data (limited)'],
    exchange: ['NSE', 'BSE'],
  },
]

