/**
 * Unified Broker Data Provider
 * =============================
 * Abstracts over multiple Indian broker APIs (Angel One + Upstox).
 * The active broker can be switched at runtime from the Settings page.
 *
 * Priority / fallback chain:
 *   1. Upstox (if authenticated)
 *   2. Angel One SmartAPI (if authenticated)
 *   3. Synthetic realistic data (market-hours-aware)
 *
 * All consumers interact with this provider — they never call broker
 * clients directly. This allows seamless broker switching without
 * changing any dashboard code.
 */

import { getMarketDataService }     from './angelone/MarketDataService'
import { getUpstoxService }         from './upstox/UpstoxMarketDataService'
import { getDhanService }           from './dhan/DhanMarketDataService'
import { getFyersService }          from './fyers/FyersMarketDataService'
import type { LiveQuote, HistoricalCandle } from './angelone/MarketDataService'

export type BrokerProvider = 'auto' | 'angelone' | 'upstox' | 'dhan' | 'fyers' | 'synthetic'

export interface ProviderStatus {
  provider: string
  isLive: boolean
  source: 'angelone' | 'upstox' | 'dhan' | 'fyers' | 'synthetic'
  connectedAt?: Date
}

// ─── BrokerDataProvider ────────────────────────────────────────────────────────

class BrokerDataProvider {
  private preferred: BrokerProvider = 'auto'

  setPreferredProvider(p: BrokerProvider) {
    this.preferred = p
    localStorage.setItem('rss_preferred_broker', p)
  }

  get preferredProvider(): BrokerProvider {
    return this.preferred
  }

  /**
   * Determines which provider is currently usable.
   * 'auto' picks the first authenticated one in order of preference.
   */
  getActiveSource(): 'angelone' | 'upstox' | 'dhan' | 'fyers' | 'synthetic' {
    if (this.preferred === 'angelone') {
      return getMarketDataService().authenticated ? 'angelone' : 'synthetic'
    }
    if (this.preferred === 'upstox') {
      return getUpstoxService().isAuthenticated ? 'upstox' : 'synthetic'
    }
    if (this.preferred === 'dhan') {
      return getDhanService().isAuthenticated ? 'dhan' : 'synthetic'
    }
    if (this.preferred === 'fyers') {
      return getFyersService().isAuthenticated ? 'fyers' : 'synthetic'
    }
    
    // Auto fallback chain: Upstox → Angel One → Dhan → Fyers → Synthetic
    if (getUpstoxService().isAuthenticated) return 'upstox'
    if (getMarketDataService().authenticated) return 'angelone'
    if (getDhanService().isAuthenticated) return 'dhan'
    if (getFyersService().isAuthenticated) return 'fyers'
    return 'synthetic'
  }

  getStatus(): ProviderStatus {
    const source = this.getActiveSource()
    const isLive = source !== 'synthetic'

    let connectedAt: Date | undefined
    if (source === 'upstox') {
      connectedAt = getUpstoxService().session?.expiresAt
    } else if (source === 'angelone') {
      connectedAt = undefined // Angel One does not store session expiry locally
    } else if (source === 'dhan' || source === 'fyers') {
      connectedAt = new Date(Date.now() + 8 * 60 * 60 * 1000) // simulated 8h expiry for personal tokens
    }

    return {
      provider: source === 'angelone'  ? 'Angel One SmartAPI' :
                source === 'upstox'    ? 'Upstox v2' :
                source === 'dhan'      ? 'Dhan HQ API' :
                source === 'fyers'     ? 'Fyers API v3' : 'Synthetic (Demo)',
      isLive,
      source,
      connectedAt,
    }
  }

  // ─── Unified Data Methods ───────────────────────────────────────────────────

  async getLiveQuotes(symbols: string[]): Promise<LiveQuote[]> {
    const source = this.getActiveSource()

    if (source === 'upstox') {
      try {
        return await getUpstoxService().getLiveQuotes(symbols)
      } catch (e) {
        console.warn('[BrokerDataProvider] Upstox quote failed, falling back:', e)
      }
    }

    if (source === 'angelone') {
      try {
        return await getMarketDataService().getLiveQuotes(symbols)
      } catch (e) {
        console.warn('[BrokerDataProvider] Angel One quote failed, falling back:', e)
      }
    }

    if (source === 'dhan') {
      try {
        return await getDhanService().getLiveQuotes(symbols)
      } catch (e) {
        console.warn('[BrokerDataProvider] Dhan quote failed, falling back:', e)
      }
    }

    if (source === 'fyers') {
      try {
        return await getFyersService().getLiveQuotes(symbols)
      } catch (e) {
        console.warn('[BrokerDataProvider] Fyers quote failed, falling back:', e)
      }
    }

    // Synthetic fallback
    const { fetchLiveQuotes } = await import('./angelone/DataAdapter')
    return fetchLiveQuotes(symbols)
  }

  async getDailyHistory(symbol: string, days = 30): Promise<HistoricalCandle[]> {
    const source = this.getActiveSource()

    if (source === 'upstox') {
      try {
        return await getUpstoxService().getDailyHistory(symbol, days)
      } catch (e) {
        console.warn('[BrokerDataProvider] Upstox history failed, falling back:', e)
      }
    }

    if (source === 'angelone') {
      try {
        return await getMarketDataService().getDailyHistory(symbol, days)
      } catch (e) {
        console.warn('[BrokerDataProvider] Angel One history failed, falling back:', e)
      }
    }

    if (source === 'dhan') {
      try {
        return await getDhanService().getDailyHistory(symbol, days)
      } catch (e) {
        console.warn('[BrokerDataProvider] Dhan history failed, falling back:', e)
      }
    }

    if (source === 'fyers') {
      try {
        return await getFyersService().getDailyHistory(symbol, days)
      } catch (e) {
        console.warn('[BrokerDataProvider] Fyers history failed, falling back:', e)
      }
    }

    const { fetchDailyHistory } = await import('./angelone/DataAdapter')
    return fetchDailyHistory(symbol, days)
  }

  async getIntradayCandles(symbol: string): Promise<HistoricalCandle[]> {
    const source = this.getActiveSource()

    if (source === 'upstox') {
      try {
        return await getUpstoxService().getIntradayCandles(symbol, '1minute')
      } catch (e) {
        console.warn('[BrokerDataProvider] Upstox intraday failed, falling back:', e)
      }
    }

    if (source === 'angelone') {
      try {
        return await getMarketDataService().getIntradayCandles(symbol)
      } catch (e) {
        console.warn('[BrokerDataProvider] Angel One intraday failed, falling back:', e)
      }
    }

    if (source === 'dhan') {
      try {
        return await getDhanService().getIntradayCandles(symbol)
      } catch (e) {
        console.warn('[BrokerDataProvider] Dhan intraday failed, falling back:', e)
      }
    }

    if (source === 'fyers') {
      try {
        return await getFyersService().getIntradayCandles(symbol)
      } catch (e) {
        console.warn('[BrokerDataProvider] Fyers intraday failed, falling back:', e)
      }
    }

    const { fetchIntradayCandles } = await import('./angelone/DataAdapter')
    return fetchIntradayCandles(symbol)
  }
}

// ─── Singleton ────────────────────────────────────────────────────────────────

let _providerInstance: BrokerDataProvider | null = null

export function getBrokerDataProvider(): BrokerDataProvider {
  if (!_providerInstance) {
    _providerInstance = new BrokerDataProvider()
    // Restore preferred provider setting
    const saved = localStorage.getItem('rss_preferred_broker') as BrokerProvider | null
    if (saved) _providerInstance.setPreferredProvider(saved)
  }
  return _providerInstance
}
