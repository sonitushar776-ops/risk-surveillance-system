/**
 * Angel One SmartAPI Integration Layer
 * =====================================
 * Complete TypeScript client for Angel One's SmartAPI covering:
 *  - Authentication (login + TOTP)
 *  - Live market quotes (LTP, OHLC, full quote)
 *  - Historical candle data (1min, 5min, 15min, 1day, etc.)
 *  - WebSocket market feed (real-time price stream)
 *  - F&O / derivatives market data
 *  - Portfolio / positions / holdings
 *
 * HOW TO GET YOUR FREE API KEY:
 * ─────────────────────────────
 * 1. Open an Angel One Demat account (free): https://www.angelone.in/open-demat-account
 * 2. Log in to https://smartapi.angelbroking.com
 * 3. Click "Create App" → choose Personal
 * 4. Copy your API Key (api_key)
 * 5. Enable TOTP on your Angel One trading app
 * 6. Add credentials to .env.local (see SETUP section below)
 *
 * ENVIRONMENT VARIABLES REQUIRED (.env.local):
 * ─────────────────────────────────────────────
 * VITE_ANGELONE_API_KEY=your_api_key_here
 * VITE_ANGELONE_CLIENT_ID=your_client_id   (e.g. A123456)
 * VITE_ANGELONE_MPIN=your_4digit_mpin
 * VITE_ANGELONE_TOTP_SECRET=your_totp_secret  (from QR setup)
 *
 * NOTE: For security, NEVER commit .env.local to git.
 * The TOTP secret is used server-side in production; for dev/demo, a
 * manual TOTP value can be entered at login time.
 */

// ─── Base URLs ────────────────────────────────────────────────────────────────

const SMARTAPI_BASE   = 'https://apiconnect.angelone.in'
const SMARTAPI_AUTH   = `${SMARTAPI_BASE}/rest/auth/angelbroking/user/v1/loginByPassword`
const SMARTAPI_HIST   = `${SMARTAPI_BASE}/rest/secure/angelbroking/historical/v1/getCandleData`
const SMARTAPI_QUOTE  = `${SMARTAPI_BASE}/rest/secure/angelbroking/market/v1/quote`
const SMARTAPI_LTP    = `${SMARTAPI_BASE}/rest/secure/angelbroking/market/v1/getLTPData`
const SMARTAPI_PORTFOLIO = `${SMARTAPI_BASE}/rest/secure/angelbroking/portfolio/v1/getHolding`
const SMARTAPI_POSITIONS = `${SMARTAPI_BASE}/rest/secure/angelbroking/order/v1/getPosition`

const SMARTAPI_WS_URL = 'wss://smartapisocket.angelone.in/smart-stream'

// ─── Types ────────────────────────────────────────────────────────────────────

export interface SmartAPICredentials {
  apiKey: string
  clientId: string
  mpin: string
  totp: string  // 6-digit TOTP value (regenerated every 30s)
}

export interface SmartAPISession {
  jwtToken: string
  refreshToken: string
  feedToken: string
  clientCode: string
  expiresAt: Date
}

export type CandleInterval =
  | 'ONE_MINUTE'
  | 'THREE_MINUTE'
  | 'FIVE_MINUTE'
  | 'TEN_MINUTE'
  | 'FIFTEEN_MINUTE'
  | 'THIRTY_MINUTE'
  | 'ONE_HOUR'
  | 'ONE_DAY'
  | 'ONE_WEEK'
  | 'ONE_MONTH'

export type Exchange = 'NSE' | 'BSE' | 'NFO' | 'BFO' | 'CDS' | 'MCX'

export interface CandleData {
  timestamp: string   // ISO date string
  open: number
  high: number
  low: number
  close: number
  volume: number
}

export interface LTPData {
  exchange: string
  tradingSymbol: string
  symbolToken: string
  open: number
  high: number
  low: number
  close: number
  ltp: number
}

export interface QuoteData extends LTPData {
  percentChange: number
  netChange: number
  avgPrice: number
  tradeVolume: number
  opnInterest: number
  upperCircuit: number
  lowerCircuit: number
  '52WeekHigh': number
  '52WeekLow': number
  depth: {
    buy: Array<{ quantity: number; price: number; orders: number }>
    sell: Array<{ quantity: number; price: number; orders: number }>
  }
}

export interface Holding {
  tradingSymbol: string
  exchange: string
  isin: string
  quantity: number
  authorisedQuantity: number
  product: string
  collateralQuantity: number
  collateralType: string
  haircut: number
  averageprice: number
  ltp: number
  symbolToken: string
  close: number
  profitAndLoss: number
  pnlPercentage: number
}

export interface Position {
  exchange: string
  symbolToken: string
  productType: string
  tradingSymbol: string
  symbolName: string
  netQuantity: number
  netPrice: number
  buyQty: number
  buyPrice: number
  sellQty: number
  sellPrice: number
  buyAmount: number
  sellAmount: number
  ltp: number
  realizedProfit: number
  unrealizedProfit: number
  totBuyVal: number
  totSellVal: number
  cfBuyQty: number
  cfSellQty: number
  cfBuyAmount: number
  cfSellAmount: number
}

// ─── NSE Symbol Token Map ─────────────────────────────────────────────────────
// Token IDs are required for SmartAPI. This covers key NSE equities + indices.
// Full list: https://margincalculator.angelbroking.com/OpenAPI_File/files/OpenAPIScripMaster.json

export const NSE_SYMBOL_TOKENS: Record<string, string> = {
  // Indices
  'NIFTY 50':       '99926000',
  'NIFTY BANK':     '99926009',
  'NIFTY IT':       '99926012',
  'NIFTY FMCG':     '99926015',
  'SENSEX':         '99919000',

  // Large Cap Equities
  'RELIANCE':       '2885',
  'HDFCBANK':       '1333',
  'INFY':           '1594',
  'TCS':            '11536',
  'ICICIBANK':      '4963',
  'HDFC':           '1330',
  'KOTAKBANK':      '1922',
  'AXISBANK':       '5900',
  'SBIN':           '3045',
  'BAJFINANCE':     '317',
  'HINDUNILVR':     '1394',
  'BHARTIARTL':     '10604',
  'WIPRO':          '3787',
  'LT':             '11483',
  'MARUTI':         '10999',
  'SUNPHARMA':      '3351',
  'TATAMOTORS':     '3456',
  'TATASTEEL':      '3499',
  'ONGC':           '2475',
  'NTPC':           '11630',
  'POWERGRID':      '14977',
  'ITC':            '1660',
  'ASIANPAINT':     '236',
  'M&M':            '2031',
  'TECHM':          '13538',
  'TITAN':          '3506',
  'NESTLE':         '17963',
  'ULTRACEMCO':     '11532',

  // F&O Instruments (monthly contracts — update expiry as needed)
  'NIFTY26MAYFUT':  '58662',
  'BANKNIFTY26MAY': '58663',
}

// Reverse map: token → symbol
export const TOKEN_SYMBOL_MAP: Record<string, string> = Object.fromEntries(
  Object.entries(NSE_SYMBOL_TOKENS).map(([sym, tok]) => [tok, sym])
)

// ─── SmartAPI Client ──────────────────────────────────────────────────────────

export class SmartAPIClient {
  private session: SmartAPISession | null = null
  private apiKey: string

  constructor(apiKey: string) {
    this.apiKey = apiKey
  }

  // ─── Authentication ─────────────────────────────────────────────────────────

  /**
   * Authenticates with Angel One SmartAPI using client credentials + TOTP.
   * The TOTP is a 6-digit code from the authenticator app linked to your
   * Angel One account (enabled in the app under Profile → Security).
   *
   * Tokens:
   *   - jwtToken   → used in Authorization header for all REST calls
   *   - feedToken  → used for WebSocket market data stream
   *   - refreshToken → used to renew jwtToken without re-login
   */
  async login(credentials: SmartAPICredentials): Promise<SmartAPISession> {
    const response = await this.post(SMARTAPI_AUTH, {
      clientcode: credentials.clientId,
      password: credentials.mpin,
      totp: credentials.totp,
    }, false) // false = no auth header on login

    if (!response.status || !response.data) {
      throw new Error(`SmartAPI login failed: ${response.message ?? 'Unknown error'}`)
    }

    this.session = {
      jwtToken:     response.data.jwtToken,
      refreshToken: response.data.refreshToken,
      feedToken:    response.data.feedToken,
      clientCode:   credentials.clientId,
      expiresAt:    new Date(Date.now() + 8 * 60 * 60 * 1000), // 8 hour TTL
    }

    return this.session
  }

  /**
   * Refreshes the JWT using the refresh token (avoids needing TOTP re-entry).
   */
  async refreshSession(): Promise<void> {
    if (!this.session) throw new Error('No active session to refresh')

    const response = await fetch(`${SMARTAPI_BASE}/rest/auth/angelbroking/jwt/v1/generateTokens`, {
      method: 'POST',
      headers: this.buildHeaders(false),
      body: JSON.stringify({ refreshToken: this.session.refreshToken }),
    })
    const data = await response.json()

    if (data.status && data.data) {
      this.session.jwtToken = data.data.jwtToken
      this.session.feedToken = data.data.feedToken
      this.session.expiresAt = new Date(Date.now() + 8 * 60 * 60 * 1000)
    }
  }

  // ─── Historical Candle Data ─────────────────────────────────────────────────

  /**
   * Fetches historical OHLCV candle data for any NSE/BSE instrument.
   *
   * @param exchange  - 'NSE' | 'BSE' | 'NFO'
   * @param symbolToken - Angel One symbol token (see NSE_SYMBOL_TOKENS above)
   * @param interval  - CandleInterval e.g. 'ONE_DAY', 'FIVE_MINUTE'
   * @param fromDate  - 'YYYY-MM-DD HH:MM' format
   * @param toDate    - 'YYYY-MM-DD HH:MM' format
   *
   * Limits (per Angel One API docs):
   *   ONE_MINUTE  → max 30 days of data per call
   *   FIVE_MINUTE → max 100 days
   *   ONE_DAY     → max 2000 days
   */
  async getHistoricalData(
    exchange: Exchange,
    symbolToken: string,
    interval: CandleInterval,
    fromDate: string,
    toDate: string
  ): Promise<CandleData[]> {
    this.requireSession()

    const response = await this.post(SMARTAPI_HIST, {
      exchange,
      symboltoken: symbolToken,
      interval,
      fromdate: fromDate,
      todate: toDate,
    })

    if (!response.status || !response.data) {
      throw new Error(`Historical data fetch failed: ${response.message}`)
    }

    // API returns array of arrays: [timestamp, open, high, low, close, volume]
    return (response.data as Array<[string, number, number, number, number, number]>).map(
      ([timestamp, open, high, low, close, volume]) => ({
        timestamp,
        open,
        high,
        low,
        close,
        volume,
      })
    )
  }

  /**
   * Convenience: fetch last N days of daily candles for a symbol.
   */
  async getDailyCandles(symbolToken: string, exchange: Exchange = 'NSE', days = 30): Promise<CandleData[]> {
    const toDate   = formatDate(new Date())
    const fromDate = formatDate(daysAgo(days))
    return this.getHistoricalData(exchange, symbolToken, 'ONE_DAY', fromDate, toDate)
  }

  /**
   * Convenience: fetch intraday 5-minute candles for today.
   */
  async getIntradayCandles(symbolToken: string, exchange: Exchange = 'NSE'): Promise<CandleData[]> {
    const toDate   = formatDateTime(new Date())
    const fromDate = formatDateTime(todayOpen())
    return this.getHistoricalData(exchange, symbolToken, 'FIVE_MINUTE', fromDate, toDate)
  }

  // ─── Live Market Quotes ─────────────────────────────────────────────────────

  /**
   * Gets Last Traded Price (LTP) for one or multiple instruments.
   * @param instruments - array of { exchange, tradingSymbol, symbolToken }
   */
  async getLTP(instruments: Array<{ exchange: Exchange; tradingSymbol: string; symbolToken: string }>): Promise<LTPData[]> {
    this.requireSession()

    const response = await this.post(SMARTAPI_LTP, {
      mode: 'LTP',
      exchangeTokens: this.groupByExchange(instruments),
    })

    if (!response.status || !response.data) {
      throw new Error(`LTP fetch failed: ${response.message}`)
    }

    // Flatten the exchange-grouped response
    const result: LTPData[] = []
    for (const [exchange, items] of Object.entries(response.data.fetched as Record<string, LTPData[]>)) {
      result.push(...items.map(item => ({ ...item, exchange })))
    }
    return result
  }

  /**
   * Gets full market quote including depth (order book), circuit limits, etc.
   */
  async getFullQuote(instruments: Array<{ exchange: Exchange; tradingSymbol: string; symbolToken: string }>): Promise<QuoteData[]> {
    this.requireSession()

    const response = await this.post(SMARTAPI_QUOTE, {
      mode: 'FULL',
      exchangeTokens: this.groupByExchange(instruments),
    })

    if (!response.status || !response.data) {
      throw new Error(`Quote fetch failed: ${response.message}`)
    }

    const result: QuoteData[] = []
    for (const items of Object.values(response.data.fetched as Record<string, QuoteData[]>)) {
      result.push(...items)
    }
    return result
  }

  /**
   * Gets OHLC quote mode (lighter than FULL, includes today's OHLC + LTP).
   */
  async getOHLCQuotes(instruments: Array<{ exchange: Exchange; tradingSymbol: string; symbolToken: string }>): Promise<LTPData[]> {
    this.requireSession()

    const response = await this.post(SMARTAPI_QUOTE, {
      mode: 'OHLC',
      exchangeTokens: this.groupByExchange(instruments),
    })

    if (!response.status || !response.data) {
      throw new Error(`OHLC fetch failed: ${response.message}`)
    }

    const result: LTPData[] = []
    for (const items of Object.values(response.data.fetched as Record<string, LTPData[]>)) {
      result.push(...items)
    }
    return result
  }

  // ─── Portfolio ───────────────────────────────────────────────────────────────

  /**
   * Fetches the authenticated user's equity holdings.
   */
  async getHoldings(): Promise<Holding[]> {
    this.requireSession()

    const response = await this.get(SMARTAPI_PORTFOLIO)
    if (!response.status || !response.data) {
      throw new Error(`Holdings fetch failed: ${response.message}`)
    }
    return response.data as Holding[]
  }

  /**
   * Fetches current open positions (intraday + delivery).
   */
  async getPositions(): Promise<Position[]> {
    this.requireSession()

    const response = await this.get(SMARTAPI_POSITIONS)
    if (!response.status || !response.data) {
      throw new Error(`Positions fetch failed: ${response.message}`)
    }
    return response.data as Position[]
  }

  // ─── WebSocket Market Feed ───────────────────────────────────────────────────

  /**
   * Opens a real-time WebSocket connection for live price streaming.
   * Uses Angel One's SmartStream WebSocket protocol.
   *
   * @param tokens - array of { exchangeType, tokens[] } to subscribe
   * @param onTick - callback invoked on each price tick
   * @param onError - callback for connection errors
   */
  openMarketFeed(
    subscriptions: Array<{ exchangeType: number; tokens: string[] }>,
    onTick: (tick: MarketTick) => void,
    onError?: (error: Event) => void
  ): () => void {
    this.requireSession()

    const ws = new WebSocket(SMARTAPI_WS_URL)
    let heartbeatInterval: ReturnType<typeof setInterval>

    ws.onopen = () => {
      // Authenticate the WebSocket connection
      ws.send(JSON.stringify({
        action: 1,
        params: {
          clientCode: this.session!.clientCode,
          feedToken: this.session!.feedToken,
          apiKey: this.apiKey,
        },
      }))

      // Subscribe to requested instruments
      ws.send(JSON.stringify({
        action: 1,  // 1 = subscribe
        params: {
          mode: 2,  // 1 = LTP, 2 = Quote, 3 = Snap Quote
          tokenList: subscriptions,
        },
      }))

      // Keepalive heartbeat every 30 seconds
      heartbeatInterval = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ action: 0 }))
        }
      }, 30_000)
    }

    ws.onmessage = (event) => {
      try {
        if (event.data instanceof ArrayBuffer) {
          const tick = parseSmartStreamBinary(event.data)
          if (tick) onTick(tick)
        } else {
          // Text messages are status/ack responses
          const msg = JSON.parse(event.data)
          if (msg.type === 'error') {
            console.error('[SmartStream] Error:', msg)
          }
        }
      } catch (e) {
        console.warn('[SmartStream] Parse error:', e)
      }
    }

    ws.onerror = (event) => {
      console.error('[SmartStream] WebSocket error:', event)
      onError?.(event)
    }

    ws.onclose = () => {
      clearInterval(heartbeatInterval)
    }

    // Return cleanup function
    return () => {
      clearInterval(heartbeatInterval)
      if (ws.readyState === WebSocket.OPEN) {
        // Unsubscribe
        ws.send(JSON.stringify({ action: 0, params: { mode: 2, tokenList: subscriptions } }))
        ws.close()
      }
    }
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────────

  private requireSession() {
    if (!this.session) throw new Error('Not authenticated. Call login() first.')
    if (new Date() > this.session.expiresAt) {
      this.refreshSession().catch(console.error)
    }
  }

  private buildHeaders(includeAuth = true): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'Accept':       'application/json',
      'X-UserType':   'USER',
      'X-SourceID':   'WEB',
      'X-ClientLocalIP': '127.0.0.1',
      'X-ClientPublicIP': '127.0.0.1',
      'X-MACAddress': '00:00:00:00:00:00',
      'X-PrivateKey': this.apiKey,
    }
    if (includeAuth && this.session) {
      headers['Authorization'] = `Bearer ${this.session.jwtToken}`
    }
    return headers
  }

  private async post(url: string, body: unknown, auth = true): Promise<SmartAPIResponse> {
    const response = await fetch(url, {
      method: 'POST',
      headers: this.buildHeaders(auth),
      body: JSON.stringify(body),
    })
    return response.json()
  }

  private async get(url: string): Promise<SmartAPIResponse> {
    const response = await fetch(url, {
      method: 'GET',
      headers: this.buildHeaders(true),
    })
    return response.json()
  }

  private groupByExchange(
    instruments: Array<{ exchange: Exchange; tradingSymbol: string; symbolToken: string }>
  ): Record<string, string[]> {
    return instruments.reduce((acc, inst) => {
      if (!acc[inst.exchange]) acc[inst.exchange] = []
      acc[inst.exchange].push(inst.symbolToken)
      return acc
    }, {} as Record<string, string[]>)
  }

  get activeSession(): SmartAPISession | null {
    return this.session
  }
}

// ─── SmartAPI Response wrapper ────────────────────────────────────────────────

interface SmartAPIResponse {
  status: boolean
  message: string
  errorcode: string
  data: unknown
}

// ─── Market Tick (parsed from WebSocket binary frame) ────────────────────────

export interface MarketTick {
  token: string
  exchangeType: number
  lastTradedPrice: number
  lastTradedTime: Date
  lastTradedQuantity: number
  tradeVolume: number
  bestBidPrice: number
  bestAskPrice: number
  netChange: number
  percentChange: number
  openPrice: number
  highPrice: number
  lowPrice: number
  closePrice: number
  upperCircuit: number
  lowerCircuit: number
}

/**
 * Parses Angel One SmartStream binary WebSocket frame.
 * The binary format is proprietary — this implements the documented byte layout.
 *
 * Frame structure (from Angel One docs):
 * Byte 0:   subscription_mode (1=LTP, 2=QUOTE, 3=SNAP_QUOTE)
 * Bytes 1-2: exchange_type (int16)
 * Bytes 3-27: token (char[25], null-terminated)
 * Bytes 28-35: sequence_number (int64)
 * Bytes 36-43: exchange_timestamp (int64, ms epoch)
 * Bytes 44-51: last_traded_price (int64, price * 100)
 * ... etc.
 */
function parseSmartStreamBinary(buffer: ArrayBuffer): MarketTick | null {
  try {
    const view = new DataView(buffer)
    const decoder = new TextDecoder('utf-8')

    const subscriptionMode = view.getUint8(0)
    const exchangeType     = view.getInt16(1, false)

    // Token: 25 bytes starting at offset 3
    const tokenBytes = new Uint8Array(buffer, 3, 25)
    const token = decoder.decode(tokenBytes).replace(/\0/g, '').trim()

    // Price fields are int64 * 100 (divide by 100 for actual price)
    const lastTradedPrice    = Number(view.getBigInt64(44, false)) / 100
    const lastTradedTime     = new Date(Number(view.getBigInt64(36, false)))
    const lastTradedQuantity = Number(view.getBigInt64(52, false))
    const tradeVolume        = Number(view.getBigInt64(60, false))
    const bestBidPrice       = Number(view.getBigInt64(68, false)) / 100
    const bestAskPrice       = Number(view.getBigInt64(76, false)) / 100
    const upperCircuit       = Number(view.getBigInt64(84, false)) / 100
    const lowerCircuit       = Number(view.getBigInt64(92, false)) / 100
    const netChange          = Number(view.getBigInt64(100, false)) / 100
    const percentChange      = Number(view.getBigInt64(108, false)) / 100

    // Extended fields (mode 2 QUOTE+)
    let openPrice = 0, highPrice = 0, lowPrice = 0, closePrice = 0
    if (subscriptionMode >= 2 && buffer.byteLength > 116) {
      openPrice  = Number(view.getBigInt64(116, false)) / 100
      highPrice  = Number(view.getBigInt64(124, false)) / 100
      lowPrice   = Number(view.getBigInt64(132, false)) / 100
      closePrice = Number(view.getBigInt64(140, false)) / 100
    }

    return {
      token,
      exchangeType,
      lastTradedPrice,
      lastTradedTime,
      lastTradedQuantity,
      tradeVolume,
      bestBidPrice,
      bestAskPrice,
      netChange,
      percentChange,
      openPrice,
      highPrice,
      lowPrice,
      closePrice,
      upperCircuit,
      lowerCircuit,
    }
  } catch {
    return null
  }
}

// ─── Date helpers ─────────────────────────────────────────────────────────────

function formatDate(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day} 09:15`
}

function formatDateTime(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  const h = String(d.getHours()).padStart(2, '0')
  const min = String(d.getMinutes()).padStart(2, '0')
  return `${y}-${m}-${day} ${h}:${min}`
}

function daysAgo(n: number): Date {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return d
}

function todayOpen(): Date {
  const d = new Date()
  d.setHours(9, 15, 0, 0)
  return d
}
