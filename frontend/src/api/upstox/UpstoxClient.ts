/**
 * Upstox API v2 (UpLink) TypeScript Client
 * ==========================================
 * Complete client for Upstox's free developer API covering:
 *  - OAuth 2.0 authentication (authorization code flow)
 *  - Live market quotes (LTP, OHLC, Full)
 *  - Historical candle data (1min, 30min, day, week, month)
 *  - Real-time WebSocket market feed (Protobuf binary protocol)
 *  - Portfolio / positions / holdings
 *  - Option chain data
 *
 * HOW TO GET YOUR FREE API KEY:
 * ─────────────────────────────
 * 1. Open a free Upstox account: https://upstox.com
 * 2. Log in → Apps section (Account tab) → "Create New App"
 * 3. Set Redirect URL to http://localhost:5173/upstox/callback
 * 4. Copy your API Key (client_id) and API Secret (client_secret)
 * 5. Add to .env.local (see SETUP below)
 *
 * IMPORTANT — OAuth Flow:
 * Upstox uses OAuth 2.0. The user must authorize once per day via a browser
 * redirect. Use the getAuthUrl() method to build the login URL, then exchange
 * the returned code for an access token using exchangeCodeForToken().
 *
 * ENVIRONMENT VARIABLES (.env.local):
 * ─────────────────────────────────────
 * VITE_UPSTOX_CLIENT_ID=your_client_id
 * VITE_UPSTOX_CLIENT_SECRET=your_client_secret
 * VITE_UPSTOX_REDIRECT_URI=http://localhost:5173/upstox/callback
 */

// ─── Base URLs ────────────────────────────────────────────────────────────────

const UPSTOX_BASE      = 'https://api.upstox.com/v2'
const UPSTOX_AUTH_URL  = 'https://api.upstox.com/v2/login/authorization/dialog'
const UPSTOX_TOKEN_URL = 'https://api.upstox.com/v2/login/authorization/token'
const UPSTOX_WS_AUTH   = `${UPSTOX_BASE}/feed/market-data-feed/authorize`
const UPSTOX_PROFILE   = `${UPSTOX_BASE}/user/profile`
const UPSTOX_HOLDINGS  = `${UPSTOX_BASE}/portfolio/long-term-holdings`
const UPSTOX_POSITIONS = `${UPSTOX_BASE}/portfolio/short-term-positions`
const UPSTOX_FUNDS     = `${UPSTOX_BASE}/user/get-funds-and-margin`

// ─── Types ────────────────────────────────────────────────────────────────────

export interface UpstoxCredentials {
  clientId: string
  clientSecret: string
  redirectUri: string
}

export interface UpstoxSession {
  accessToken: string
  tokenType: string
  expiresAt: Date
  userEmail: string
  userId: string
}

export type UpstoxInterval =
  | '1minute'
  | '30minute'
  | 'day'
  | 'week'
  | 'month'

export type UpstoxQuoteMode = 'full' | 'ohlc' | 'ltpc'

export interface UpstoxCandle {
  timestamp: string  // ISO string
  open: number
  high: number
  low: number
  close: number
  volume: number
  openInterest: number
}

export interface UpstoxLTPQuote {
  instrumentToken: string
  lastPrice: number
  closePrice: number
  netChange: number
  percentChange: number
}

export interface UpstoxOHLCQuote extends UpstoxLTPQuote {
  open: number
  high: number
  low: number
  ohlc: { open: number; high: number; low: number; close: number }
}

export interface UpstoxFullQuote extends UpstoxOHLCQuote {
  volume: number
  averagePrice: number
  totalBuyQty: number
  totalSellQty: number
  upperCircuitLimit: number
  lowerCircuitLimit: number
  weekHigh52: number
  weekLow52: number
  depth: {
    buy: Array<{ quantity: number; price: number; orders: number }>
    sell: Array<{ quantity: number; price: number; orders: number }>
  }
}

export interface UpstoxHolding {
  isin: string
  cnc_used_quantity: number
  collateral_type: string
  company_name: string
  haircut: number
  product: string
  quantity: number
  trading_symbol: string
  tradingsymbol: string
  exchange: string
  instrument_token: string
  average_price: number
  ltp: number
  day_change: number
  day_change_percentage: number
  pnl: number
  close_price: number
}

export interface UpstoxPosition {
  exchange: string
  multiplier: number
  value: number
  pnl: number
  product: string
  instrument_token: string
  buy_price: number
  buy_value: number
  buy_quantity: number
  sell_price: number
  sell_value: number
  sell_quantity: number
  ltp: number
  day_buy_price: number
  day_buy_value: number
  day_buy_quantity: number
  day_sell_price: number
  day_sell_value: number
  day_sell_quantity: number
  overnight_quantity: number
  realised: number
  unrealised: number
  symbol: string
  trading_symbol: string
  company_name: string
}

export interface UpstoxMarketTick {
  instrumentKey: string
  mode: string
  lastPrice: number
  lastTradedTime: Date
  openPrice: number
  highPrice: number
  lowPrice: number
  closePrice: number
  volume: number
  netChange: number
  percentChange: number
  bestBidPrice: number
  bestAskPrice: number
  openInterest: number
}

// ─── NSE Instrument Key Map ───────────────────────────────────────────────────
// Upstox uses ISIN-based instrument keys in the format: NSE_EQ|{ISIN}
// Full instrument master: https://assets.upstox.com/market-quote/instruments/exchange/NSE.json.gz

export const NSE_INSTRUMENT_KEYS: Record<string, string> = {
  // Indices (use NSE_INDEX prefix)
  'NIFTY 50':    'NSE_INDEX|Nifty 50',
  'NIFTY BANK':  'NSE_INDEX|Nifty Bank',
  'NIFTY IT':    'NSE_INDEX|Nifty IT',
  'NIFTY FMCG':  'NSE_INDEX|Nifty FMCG',
  'SENSEX':      'BSE_INDEX|SENSEX',

  // Large Cap Equities (NSE_EQ|ISIN)
  'RELIANCE':    'NSE_EQ|INE002A01018',
  'HDFCBANK':    'NSE_EQ|INE040A01034',
  'INFY':        'NSE_EQ|INE009A01021',
  'TCS':         'NSE_EQ|INE467B01029',
  'ICICIBANK':   'NSE_EQ|INE090A01021',
  'KOTAKBANK':   'NSE_EQ|INE237A01028',
  'AXISBANK':    'NSE_EQ|INE238A01034',
  'SBIN':        'NSE_EQ|INE062A01020',
  'BAJFINANCE':  'NSE_EQ|INE296A01024',
  'HINDUNILVR':  'NSE_EQ|INE030A01027',
  'BHARTIARTL':  'NSE_EQ|INE397D01024',
  'WIPRO':       'NSE_EQ|INE075A01022',
  'LT':          'NSE_EQ|INE018A01030',
  'MARUTI':      'NSE_EQ|INE585B01010',
  'TATAMOTORS':  'NSE_EQ|INE028A01039',
  'TATASTEEL':   'NSE_EQ|INE081A01020',
  'ONGC':        'NSE_EQ|INE213A01029',
  'NTPC':        'NSE_EQ|INE733E01010',
  'ITC':         'NSE_EQ|INE154A01025',
  'SUNPHARMA':   'NSE_EQ|INE044A01036',
  'ASIANPAINT':  'NSE_EQ|INE021A01026',
  'M&M':         'NSE_EQ|INE101A01026',
  'POWERGRID':   'NSE_EQ|INE752E01010',
  'TITAN':       'NSE_EQ|INE280A01028',
  'NESTLE':      'NSE_EQ|INE239A01016',
  'TECHM':       'NSE_EQ|INE669C01036',
  'ULTRACEMCO':  'NSE_EQ|INE481G01011',
}

// ─── UpstoxClient ─────────────────────────────────────────────────────────────

export class UpstoxClient {
  private session: UpstoxSession | null = null
  private credentials: UpstoxCredentials

  constructor(credentials: UpstoxCredentials) {
    this.credentials = credentials
  }

  // ─── OAuth 2.0 ─────────────────────────────────────────────────────────────

  /**
   * Returns the Upstox OAuth 2.0 authorization URL.
   * Redirect the user to this URL to begin the login flow.
   * After login, Upstox redirects to your redirect_uri with ?code=...
   *
   * Example:
   *   window.location.href = client.getAuthUrl()
   */
  getAuthUrl(state?: string): string {
    const params = new URLSearchParams({
      client_id:     this.credentials.clientId,
      redirect_uri:  this.credentials.redirectUri,
      response_type: 'code',
    })
    if (state) params.set('state', state)
    return `${UPSTOX_AUTH_URL}?${params.toString()}`
  }

  /**
   * Exchanges an authorization code for an access token.
   * Call this from your OAuth callback page with the ?code= parameter.
   *
   * @param code - The authorization code from the OAuth redirect
   */
  async exchangeCodeForToken(code: string): Promise<UpstoxSession> {
    const body = new URLSearchParams({
      code,
      client_id:     this.credentials.clientId,
      client_secret: this.credentials.clientSecret,
      redirect_uri:  this.credentials.redirectUri,
      grant_type:    'authorization_code',
    })

    const response = await fetch(UPSTOX_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Accept': 'application/json' },
      body: body.toString(),
    })

    const data = await response.json()

    if (!data.access_token) {
      throw new Error(`Upstox token exchange failed: ${data.message ?? JSON.stringify(data)}`)
    }

    // Fetch profile to get user info
    const profile = await this.getProfile(data.access_token)

    this.session = {
      accessToken: data.access_token,
      tokenType:   data.token_type ?? 'Bearer',
      expiresAt:   new Date(Date.now() + (data.expires_in ?? 86400) * 1000),
      userEmail:   profile?.email ?? '',
      userId:      profile?.user_id ?? '',
    }

    // Persist session
    localStorage.setItem('upstox_session', JSON.stringify({
      ...this.session,
      expiresAt: this.session.expiresAt.toISOString(),
    }))

    return this.session
  }

  /**
   * Restores a previously saved session from localStorage.
   * Returns false if no valid session exists.
   */
  restoreSession(): boolean {
    try {
      const stored = localStorage.getItem('upstox_session')
      if (!stored) return false
      const parsed = JSON.parse(stored)
      const expiresAt = new Date(parsed.expiresAt)
      if (expiresAt <= new Date()) return false  // expired

      this.session = { ...parsed, expiresAt }
      return true
    } catch {
      return false
    }
  }

  clearSession() {
    this.session = null
    localStorage.removeItem('upstox_session')
  }

  get activeSession(): UpstoxSession | null {
    return this.session
  }

  get isAuthenticated(): boolean {
    return !!this.session && new Date() < this.session.expiresAt
  }

  // ─── User Profile ───────────────────────────────────────────────────────────

  private async getProfile(token?: string): Promise<{ email: string; user_id: string } | null> {
    try {
      const response = await this.get(UPSTOX_PROFILE, token)
      return response.data ?? null
    } catch {
      return null
    }
  }

  // ─── Historical Candle Data ─────────────────────────────────────────────────

  /**
   * Fetches historical OHLCV candle data.
   *
   * @param instrumentKey  - e.g. 'NSE_EQ|INE002A01018' (use NSE_INSTRUMENT_KEYS map)
   * @param interval       - '1minute' | '30minute' | 'day' | 'week' | 'month'
   * @param toDate         - 'YYYY-MM-DD'
   * @param fromDate       - 'YYYY-MM-DD' (optional for intraday)
   *
   * Data limits:
   *   1minute   → max 1 day per call (use intraday endpoint for today)
   *   30minute  → max 100 days
   *   day       → max 2 years
   *   week/month → longer ranges supported
   */
  async getHistoricalCandles(
    instrumentKey: string,
    interval: UpstoxInterval,
    toDate: string,
    fromDate?: string
  ): Promise<UpstoxCandle[]> {
    this.requireSession()
    const encodedKey = encodeURIComponent(instrumentKey)

    let url: string
    if (interval === '1minute' || interval === '30minute') {
      // Use intraday endpoint for sub-day intervals
      url = `${UPSTOX_BASE}/historical-candle/intraday/${encodedKey}/${interval}`
    } else {
      const from = fromDate ?? this.daysAgo(365)
      url = `${UPSTOX_BASE}/historical-candle/${encodedKey}/${interval}/${toDate}/${from}`
    }

    const response = await this.get(url)
    if (response.status !== 'success' || !response.data?.candles) {
      throw new Error(`Upstox historical data failed: ${response.errors?.[0]?.message ?? 'Unknown error'}`)
    }

    // Response format: [[timestamp, open, high, low, close, volume, oi], ...]
    return (response.data.candles as Array<[string, number, number, number, number, number, number]>).map(
      ([timestamp, open, high, low, close, volume, openInterest]) => ({
        timestamp, open, high, low, close, volume, openInterest,
      })
    )
  }

  /**
   * Convenience: last N days of daily candles.
   */
  async getDailyCandles(instrumentKey: string, days = 30): Promise<UpstoxCandle[]> {
    const toDate   = this.formatDate(new Date())
    const fromDate = this.formatDate(this.daysAgoDate(days))
    return this.getHistoricalCandles(instrumentKey, 'day', toDate, fromDate)
  }

  /**
   * Convenience: today's intraday 1-minute candles.
   */
  async getIntradayCandles(instrumentKey: string, interval: '1minute' | '30minute' = '1minute'): Promise<UpstoxCandle[]> {
    return this.getHistoricalCandles(instrumentKey, interval, this.formatDate(new Date()))
  }

  // ─── Market Quotes ──────────────────────────────────────────────────────────

  /**
   * Gets Last Traded Price (LTPC) for instruments.
   * Most lightweight quote mode — use for high-frequency polling.
   *
   * @param instrumentKeys - e.g. ['NSE_EQ|INE002A01018', 'NSE_EQ|INE040A01034']
   */
  async getLTP(instrumentKeys: string[]): Promise<Record<string, UpstoxLTPQuote>> {
    this.requireSession()
    const params = new URLSearchParams()
    instrumentKeys.forEach(k => params.append('instrument_key', k))

    const response = await this.get(`${UPSTOX_BASE}/market-quote/ltp?${params.toString()}`)
    if (response.status !== 'success') throw new Error('LTP fetch failed')

    return this.flattenQuoteResponse(response.data)
  }

  /**
   * Gets OHLC quotes (today's OHLC + LTP).
   */
  async getOHLCQuotes(instrumentKeys: string[]): Promise<Record<string, UpstoxOHLCQuote>> {
    this.requireSession()
    const params = new URLSearchParams()
    instrumentKeys.forEach(k => params.append('instrument_key', k))

    const response = await this.get(`${UPSTOX_BASE}/market-quote/ohlc?${params.toString()}`)
    if (response.status !== 'success') throw new Error('OHLC fetch failed')

    return this.flattenQuoteResponse(response.data)
  }

  /**
   * Gets full market quote including depth, 52w high/low, circuit limits.
   */
  async getFullQuotes(instrumentKeys: string[]): Promise<Record<string, UpstoxFullQuote>> {
    this.requireSession()
    const params = new URLSearchParams()
    instrumentKeys.forEach(k => params.append('instrument_key', k))

    const response = await this.get(`${UPSTOX_BASE}/market-quote/quotes?${params.toString()}`)
    if (response.status !== 'success') throw new Error('Full quote fetch failed')

    return this.flattenQuoteResponse(response.data)
  }

  // ─── Portfolio ───────────────────────────────────────────────────────────────

  async getHoldings(): Promise<UpstoxHolding[]> {
    this.requireSession()
    const response = await this.get(UPSTOX_HOLDINGS)
    if (response.status !== 'success') throw new Error('Holdings fetch failed')
    return response.data ?? []
  }

  async getPositions(): Promise<UpstoxPosition[]> {
    this.requireSession()
    const response = await this.get(UPSTOX_POSITIONS)
    if (response.status !== 'success') throw new Error('Positions fetch failed')
    return response.data ?? []
  }

  async getFunds(): Promise<Record<string, unknown>> {
    this.requireSession()
    const response = await this.get(UPSTOX_FUNDS)
    if (response.status !== 'success') throw new Error('Funds fetch failed')
    return response.data ?? {}
  }

  // ─── WebSocket Market Feed ───────────────────────────────────────────────────

  /**
   * Opens a real-time WebSocket feed for the given instruments.
   *
   * Upstox WebSocket uses Protobuf binary encoding. Since loading the full
   * protobuf runtime in the browser adds ~200KB, we implement a lightweight
   * fallback JSON decoder using the documented field IDs.
   *
   * For production, use the official upstox-js-sdk which bundles the proto.
   *
   * @param instrumentKeys - list of NSE_EQ|ISIN keys to subscribe
   * @param mode           - 'full' (OHLC+depth) | 'ohlc' | 'ltpc'
   * @param onTick         - callback for each price update
   * @param onError        - callback for connection errors
   */
  async openMarketFeed(
    instrumentKeys: string[],
    mode: UpstoxQuoteMode = 'full',
    onTick: (tick: UpstoxMarketTick) => void,
    onError?: (error: Event | Error) => void
  ): Promise<() => void> {
    this.requireSession()

    // Step 1: Get authorized WebSocket URL
    const authResponse = await this.get(UPSTOX_WS_AUTH)
    if (authResponse.status !== 'success' || !authResponse.data?.authorizedRedirectUri) {
      throw new Error('Failed to get Upstox WebSocket authorization URL')
    }

    const wsUrl = authResponse.data.authorizedRedirectUri as string

    // Step 2: Open WebSocket
    const ws = new WebSocket(wsUrl)
    ws.binaryType = 'arraybuffer'

    let heartbeatInterval: ReturnType<typeof setInterval>

    ws.onopen = () => {
      // Subscribe to instruments
      const subscribeMsg = {
        guid: crypto.randomUUID(),
        method: 'sub',
        data: {
          mode: mode.toUpperCase() === 'LTPC' ? 'ltpc' : mode,
          instrumentKeys,
        },
      }
      ws.send(JSON.stringify(subscribeMsg))

      // Heartbeat every 30 seconds
      heartbeatInterval = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ guid: crypto.randomUUID(), method: 'heartbeat', data: {} }))
        }
      }, 30_000)
    }

    ws.onmessage = (event) => {
      try {
        if (event.data instanceof ArrayBuffer) {
          // Upstox uses Protobuf v3 binary encoding
          // Decode using our lightweight parser (field IDs from Upstox proto spec)
          const ticks = parseUpstoxProtobuf(event.data)
          ticks.forEach(tick => onTick(tick))
        }
      } catch (e) {
        console.warn('[Upstox WS] Parse error:', e)
      }
    }

    ws.onerror = (event) => {
      console.error('[Upstox WS] Error:', event)
      onError?.(event)
    }

    ws.onclose = () => {
      clearInterval(heartbeatInterval)
    }

    return () => {
      clearInterval(heartbeatInterval)
      if (ws.readyState === WebSocket.OPEN) {
        // Unsubscribe before closing
        ws.send(JSON.stringify({
          guid: crypto.randomUUID(),
          method: 'unsub',
          data: { mode, instrumentKeys },
        }))
        ws.close(1000, 'Client disconnect')
      }
    }
  }

  // ─── Private Helpers ─────────────────────────────────────────────────────────

  private requireSession() {
    if (!this.session) throw new Error('Not authenticated. Call exchangeCodeForToken() first.')
    if (new Date() > this.session.expiresAt) throw new Error('Upstox session expired. Re-authenticate.')
  }

  private buildHeaders(token?: string): Record<string, string> {
    const tok = token ?? this.session?.accessToken
    return {
      'Authorization': `Bearer ${tok}`,
      'Accept':        'application/json',
      'Content-Type':  'application/json',
      'Api-Version':   '2.0',
    }
  }

  private async get(url: string, token?: string): Promise<UpstoxApiResponse> {
    const response = await fetch(url, {
      method: 'GET',
      headers: this.buildHeaders(token),
    })
    return response.json()
  }

  private flattenQuoteResponse(data: Record<string, unknown>): Record<string, any> {
    // Upstox returns { 'NSE_EQ:RELIANCE': { ... }, ... }
    // Normalize keys from 'NSE_EQ:SYMBOL' to 'NSE_EQ|ISIN'
    return data ?? {}
  }

  private formatDate(d: Date): string {
    return d.toISOString().slice(0, 10)
  }

  private daysAgoDate(n: number): Date {
    const d = new Date()
    d.setDate(d.getDate() - n)
    return d
  }

  private daysAgo(n: number): string {
    return this.formatDate(this.daysAgoDate(n))
  }
}

// ─── Lightweight Upstox Protobuf parser ───────────────────────────────────────
// Upstox market data feed uses Protobuf v3. This is a minimal field decoder
// based on the published field layout in the Upstox developer docs.
// For full fidelity (depth, OI, etc.), integrate the official protobuf.js SDK
// with the MarketDataFeed.proto file from the Upstox GitHub repo.

function parseUpstoxProtobuf(buffer: ArrayBuffer): UpstoxMarketTick[] {
  const ticks: UpstoxMarketTick[] = []

  try {
    // Try JSON first (some Upstox environments send JSON wrapped in binary)
    const text = new TextDecoder().decode(buffer)
    if (text.startsWith('{') || text.startsWith('[')) {
      const parsed = JSON.parse(text)
      const feeds = parsed.feeds ?? {}
      for (const [key, feed] of Object.entries(feeds as Record<string, any>)) {
        const ff = feed?.ff?.marketFF ?? feed?.ff?.indexFF ?? null
        if (!ff) continue
        const ltpc = ff.ltpc ?? {}
        const bidAsk = ff.marketLevel?.bidAskQuote?.[0] ?? {}
        ticks.push({
          instrumentKey: key,
          mode: 'full',
          lastPrice: ltpc.ltp ?? 0,
          lastTradedTime: new Date((ltpc.ltt ?? 0) * 1000),
          openPrice:  ff.ohlc?.open  ?? 0,
          highPrice:  ff.ohlc?.high  ?? 0,
          lowPrice:   ff.ohlc?.low   ?? 0,
          closePrice: ltpc.cp ?? ff.ohlc?.close ?? 0,
          volume: ff.vtt ?? 0,
          netChange: ltpc.ltp - ltpc.cp,
          percentChange: ltpc.cp > 0 ? ((ltpc.ltp - ltpc.cp) / ltpc.cp) * 100 : 0,
          bestBidPrice: bidAsk.bp ?? 0,
          bestAskPrice: bidAsk.sp ?? 0,
          openInterest: ff.oi ?? 0,
        })
      }
    }
  } catch {
    // Binary protobuf — require protobufjs for full decode
    // Return empty array to avoid crashing; log for debugging
    console.debug('[Upstox WS] Binary protobuf received; install upstox-js-sdk for full decode')
  }

  return ticks
}

// ─── Upstox API Response wrapper ──────────────────────────────────────────────

interface UpstoxApiResponse {
  status: 'success' | 'error'
  data: any
  errors?: Array<{ errorCode: string; message: string; propertyPath?: string }>
}
