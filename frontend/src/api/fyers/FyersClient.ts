/**
 * Fyers API v3 TypeScript Client
 * =================================
 * Complete client for Fyers' free developer API covering:
 *  - Token-based authentication (App ID + Access Token)
 *  - Historical candle data (intraday & daily)
 *  - Real-time WebSocket market feed
 *  - Portfolio / positions / holdings
 *
 * HOW TO GET YOUR FREE API KEY:
 * ─────────────────────────────
 * 1. Log in to Fyers developer portal: https://api.fyers.in
 * 2. Create a new App to get your Client ID (App ID)
 * 3. Generate a 1-day developer Access Token via their OAuth redirect flow
 * 4. Add to .env.local
 *
 * ENVIRONMENT VARIABLES (.env.local):
 * ─────────────────────────────────────
 * VITE_FYERS_APP_ID=your_fyers_app_id
 * VITE_FYERS_ACCESS_TOKEN=your_fyers_access_token
 */

const FYERS_BASE = 'https://api-t1.fyers.in/api/v3'
const FYERS_DATA = 'https://api-t1.fyers.in/data'

export interface FyersCredentials {
  appId: string
  accessToken: string
}

export interface FyersHolding {
  isin: string
  symbol: string
  qty: number
  costPrice: number
  marketVal: number
  pnl: number
}

export interface FyersPosition {
  symbol: string
  buyQty: number
  buyAvg: number
  sellQty: number
  sellAvg: number
  netQty: number
  realized_pnl: number
  unrealized_pnl: number
  ltp: number
}

export interface FyersCandle {
  timestamp: string
  open: number
  high: number
  low: number
  close: number
  volume: number
}

// Map standard symbols to Fyers symbol formats (NSE:{SYMBOL}-EQ)
export const FYERS_SYMBOL_FORMATS: Record<string, string> = {
  'RELIANCE':   'NSE:RELIANCE-EQ',
  'HDFCBANK':   'NSE:HDFCBANK-EQ',
  'INFY':       'NSE:INFY-EQ',
  'TCS':        'NSE:TCS-EQ',
  'ICICIBANK':  'NSE:ICICIBANK-EQ',
  'AXISBANK':   'NSE:AXISBANK-EQ',
  'SBIN':       'NSE:SBIN-EQ',
  'BAJFINANCE': 'NSE:BAJFINANCE-EQ',
  'HINDUNILVR': 'NSE:HINDUNILVR-EQ',
  'BHARTIARTL': 'NSE:BHARTIARTL-EQ',
  'WIPRO':      'NSE:WIPRO-EQ',
  'LT':         'NSE:LT-EQ',
  'MARUTI':     'NSE:MARUTI-EQ',
  'TATAMOTORS': 'NSE:TATAMOTORS-EQ',
  'TATASTEEL':  'NSE:TATASTEEL-EQ',
  'ONGC':       'NSE:ONGC-EQ',
  'NTPC':       'NSE:NTPC-EQ',
  'ITC':        'NSE:ITC-EQ',
  'SUNPHARMA':  'NSE:SUNPHARMA-EQ',
  'ASIANPAINT': 'NSE:ASIANPAINT-EQ',
}

export class FyersClient {
  private credentials: FyersCredentials

  constructor(credentials: FyersCredentials) {
    this.credentials = credentials
  }

  get isAuthenticated(): boolean {
    return !!this.credentials.accessToken && !!this.credentials.appId
  }

  // ─── Portfolio ───────────────────────────────────────────────────────────────

  async getProfile(): Promise<any> {
    return this.request('/profile')
  }

  async getHoldings(): Promise<FyersHolding[]> {
    const response = await this.request('/holdings')
    return response.holdings || []
  }

  async getPositions(): Promise<FyersPosition[]> {
    const response = await this.request('/positions')
    return response.netPositions || []
  }

  async getFunds(): Promise<any> {
    return this.request('/funds')
  }

  // ─── Market Data ───────────────────────────────────────────────────────────

  /**
   * Fetches historical candle data.
   */
  async getHistoricalData(
    symbol: string,
    resolution: '1' | '5' | '15' | '30' | '60' | 'D',
    range_from: string, // YYYY-MM-DD
    range_to: string    // YYYY-MM-DD
  ): Promise<FyersCandle[]> {
    const params = new URLSearchParams({
      symbol,
      resolution,
      date_format: '1', // yyyy-mm-dd
      range_from,
      range_to,
    })

    const url = `${FYERS_DATA}/history?${params.toString()}`
    const response = await this.requestUrl(url)

    if (response.s !== 'ok' || !response.candles) {
      throw new Error(`Fyers history failed: ${response.message ?? JSON.stringify(response)}`)
    }

    // Response structure: [ [epoch, open, high, low, close, volume], ... ]
    return response.candles.map((c: any) => ({
      timestamp: new Date(c[0] * 1000).toISOString(),
      open: c[1],
      high: c[2],
      low: c[3],
      close: c[4],
      volume: c[5],
    }))
  }

  // ─── WebSocket Live Stream ───────────────────────────────────────────────────

  async openMarketFeed(
    symbols: string[],
    onTick: (data: any) => void,
    onError?: (error: any) => void
  ): Promise<() => void> {
    const wsUrl = `wss://api-t1.fyers.in/socket/v3/data`
    const ws = new WebSocket(wsUrl)

    ws.onopen = () => {
      // Authenticate socket session
      const authMsg = {
        t: 'auth',
        appId: this.credentials.appId,
        accessToken: this.credentials.accessToken,
      }
      ws.send(JSON.stringify(authMsg))

      // Subscribe to quotes
      const subMsg = {
        t: 'sub',
        symbols,
        dataType: 'symbolData', // tick-by-tick quotes
      }
      ws.send(JSON.stringify(subMsg))
    }

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data)
        if (data.t === 'd') { // data package
          onTick(data.d)
        }
      } catch (e) {
        // Skip
      }
    }

    ws.onerror = (e) => {
      onError?.(e)
    }

    return () => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.close()
      }
    }
  }

  // ─── Private Request Helpers ─────────────────────────────────────────────────

  private async request(path: string, options: RequestInit = {}): Promise<any> {
    return this.requestUrl(`${FYERS_BASE}${path}`, options)
  }

  private async requestUrl(url: string, options: RequestInit = {}): Promise<any> {
    const headers = {
      'Authorization': `${this.credentials.appId}:${this.credentials.accessToken}`,
      'Content-Type': 'application/json',
    }

    const response = await fetch(url, {
      ...options,
      headers: {
        ...headers,
        ...options.headers,
      },
    })

    if (!response.ok) {
      const text = await response.text()
      throw new Error(`Fyers Error (${response.status}): ${text}`)
    }

    return response.json()
  }
}
