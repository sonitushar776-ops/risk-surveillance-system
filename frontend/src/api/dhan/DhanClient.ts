/**
 * Dhan HQ API v2 TypeScript Client
 * ====================================
 * Complete client for Dhan's free developer API covering:
 *  - Token-based authentication (personal access token generated from Dhan HQ)
 *  - Live market quotes (LTP, OHLC)
 *  - Historical candle data (intraday & daily)
 *  - Real-time WebSocket market feed
 *  - Portfolio / positions / holdings
 *
 * HOW TO GET YOUR FREE API KEY:
 * ─────────────────────────────
 * 1. Log in to Dhan web portal: https://dhan.co
 * 2. Navigate to DhanHQ Developer APIs section
 * 3. Generate a personal Access Token (no authorization code flow required for personal use)
 * 4. Add to .env.local (see SETUP below)
 *
 * ENVIRONMENT VARIABLES (.env.local):
 * ─────────────────────────────────────
 * VITE_DHAN_CLIENT_ID=your_dhan_client_id
 * VITE_DHAN_ACCESS_TOKEN=your_personal_access_token
 */

const DHAN_BASE = 'https://api.dhan.co'

export interface DhanCredentials {
  clientId: string
  accessToken: string
}

export interface DhanHolding {
  isin: string
  tradingSymbol: string
  exchange: string
  quantity: number
  avgCostPrice: number
  currentPrice: number
  totalChange: number
  totalChangePct: number
}

export interface DhanPosition {
  tradingSymbol: string
  exchange: string
  positionType: string
  buyQty: number
  buyAvg: number
  sellQty: number
  sellAvg: number
  netQty: number
  realizedProfit: number
  unrealizedProfit: number
  lastPrice: number
}

export interface DhanCandle {
  timestamp: string
  open: number
  high: number
  low: number
  close: number
  volume: number
}

// Map standard symbols to Dhan security IDs (required for quotes/historical)
// Full master CSV list available at: https://images.dhan.co/api-data/api-scrip-master.csv
export const DHAN_SECURITY_IDS: Record<string, { securityId: string; exchange: string }> = {
  'RELIANCE':   { securityId: '2885', exchange: 'NSE' },
  'HDFCBANK':   { securityId: '1333', exchange: 'NSE' },
  'INFY':       { securityId: '1594', exchange: 'NSE' },
  'TCS':        { securityId: '11536', exchange: 'NSE' },
  'ICICIBANK':  { securityId: '4963', exchange: 'NSE' },
  'AXISBANK':   { securityId: '5900', exchange: 'NSE' },
  'SBIN':       { securityId: '3045', exchange: 'NSE' },
  'BAJFINANCE': { securityId: '317', exchange: 'NSE' },
  'HINDUNILVR': { securityId: '1394', exchange: 'NSE' },
  'BHARTIARTL': { securityId: '10604', exchange: 'NSE' },
  'WIPRO':      { securityId: '3787', exchange: 'NSE' },
  'LT':         { securityId: '11483', exchange: 'NSE' },
  'MARUTI':     { securityId: '10999', exchange: 'NSE' },
  'TATAMOTORS': { securityId: '3456', exchange: 'NSE' },
  'TATASTEEL':  { securityId: '3499', exchange: 'NSE' },
  'ONGC':       { securityId: '2475', exchange: 'NSE' },
  'NTPC':       { securityId: '11630', exchange: 'NSE' },
  'ITC':        { securityId: '1660', exchange: 'NSE' },
  'SUNPHARMA':  { securityId: '3351', exchange: 'NSE' },
  'ASIANPAINT': { securityId: '236', exchange: 'NSE' },
}

export class DhanClient {
  private credentials: DhanCredentials

  constructor(credentials: DhanCredentials) {
    this.credentials = credentials
  }

  get isAuthenticated(): boolean {
    return !!this.credentials.accessToken && !!this.credentials.clientId
  }

  // ─── Portfolio ───────────────────────────────────────────────────────────────

  async getHoldings(): Promise<DhanHolding[]> {
    const response = await this.request('/holdings')
    return response || []
  }

  async getPositions(): Promise<DhanPosition[]> {
    const response = await this.request('/positions')
    return response || []
  }

  async getMargin(): Promise<any> {
    return this.request('/margin')
  }

  // ─── Market Data ───────────────────────────────────────────────────────────

  /**
   * Fetches historical data from DhanHQ Charts API.
   */
  async getHistoricalData(
    securityId: string,
    exchange: string,
    instrumentType: 'EQUITY' | 'INDEX' | 'FUTURE' | 'OPTION',
    interval: '1' | '5' | '15' | '30' | '60' | 'D',
    from: string, // YYYY-MM-DD
    to: string    // YYYY-MM-DD
  ): Promise<DhanCandle[]> {
    const body = {
      securityId,
      exchangeSegment: exchange === 'NSE' ? 'NSE_EQ' : 'BSE_EQ',
      instrumentType,
      expiryCode: 0,
      fromDate: from,
      toDate: to,
    }

    // Interval mapping for charts API
    let intervalParam = interval
    if (interval === 'D') intervalParam = 'D'

    const response = await this.request(`/charts/historical/${securityId}`, {
      method: 'POST',
      body: JSON.stringify({ ...body, interval: intervalParam }),
    })

    if (!response || !response.candles) {
      throw new Error(`Dhan Charts failed: ${JSON.stringify(response)}`)
    }

    // response.candles format: [ [time, open, high, low, close, volume], ... ]
    return response.candles.map((c: any) => ({
      timestamp: new Date(c[0] * 1000).toISOString(),
      open: c[1],
      high: c[2],
      low: c[3],
      close: c[4],
      volume: c[5],
    }))
  }

  // ─── Live Data Websocket ──────────────────────────────────────────────────────

  async openMarketFeed(
    securityIds: string[],
    onTick: (data: any) => void,
    onError?: (error: any) => void
  ): Promise<() => void> {
    const wsUrl = `wss://api-feed.dhan.co`
    const ws = new WebSocket(wsUrl)

    ws.onopen = () => {
      // Authenticate WebSocket session
      const authMsg = {
        apiToken: this.credentials.accessToken,
        clientId: this.credentials.clientId,
        requestType: 'AUTHORIZE',
      }
      ws.send(JSON.stringify(authMsg))

      // Subscribe to quotes
      const subMsg = {
        requestType: 'SUBSCRIBE',
        instrumentList: securityIds.map(id => ({
          securityId: id,
          exchangeSegment: 'NSE_EQ',
        })),
        feedType: 'LTP', // LTP or Ticker or Quote
      }
      ws.send(JSON.stringify(subMsg))
    }

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data)
        if (data.feedType === 'LTP' || data.feedType === 'QUOTE') {
          onTick(data)
        }
      } catch (e) {
        // Skip binary or other formatted packages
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

  // ─── Private Base HTTP Request ───────────────────────────────────────────────

  private async request(path: string, options: RequestInit = {}): Promise<any> {
    const url = `${DHAN_BASE}${path}`
    const headers = {
      'access-token': this.credentials.accessToken,
      'client-id': this.credentials.clientId,
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    }

    const response = await fetch(url, {
      ...options,
      headers: {
        ...headers,
        ...options.headers,
      },
    })

    if (!response.ok) {
      const errorText = await response.text()
      throw new Error(`Dhan API Error (${response.status}): ${errorText}`)
    }

    return response.json()
  }
}
