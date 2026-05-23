/**
 * Mock data generator for the RSS frontend.
 * Produces realistic-looking financial data for development and demonstration.
 * All data is seeded deterministically so it's consistent across page loads.
 */

import type {
  Broker, Trader, Trade, Alert, AuditLog, InfrastructureMetric,
  SuspiciousActivity, DashboardSummary, RiskSummary, Position,
  SuspiciousPattern, AlertSeverity
} from '../types'

// ─── Instruments traded on the platform ─────────────────────────────────────
const INSTRUMENTS = [
  'NIFTY50', 'BANKNIFTY', 'RELIANCE', 'HDFCBANK', 'INFY', 'TCS',
  'ICICIBANK', 'WIPRO', 'LT', 'ONGC', 'TATAMOTORS', 'SBIN',
  'BHARTIARTL', 'MARUTI', 'AXISBANK', 'KOTAKBANK', 'ITC', 'SUNPHARMA',
  'TATASTEEL', 'POWERGRID', 'NTPC', 'HINDUNILVR', 'BAJFINANCE', 'ASIANPAINT',
]

const EXCHANGES = ['NSE', 'BSE', 'NSE_FO', 'BSE_FO']

const BROKER_NAMES = [
  { code: 'BRK001', name: 'Meridian Capital Securities', regulator: 'SEBI', country: 'India' },
  { code: 'BRK002', name: 'Apex Prime Broking Ltd', regulator: 'SEBI', country: 'India' },
  { code: 'BRK003', name: 'Zenith Financial Services', regulator: 'SEBI', country: 'India' },
  { code: 'BRK004', name: 'Falcon Institutional Trading', regulator: 'SEBI', country: 'India' },
  { code: 'BRK005', name: 'Horizon Securities Pvt Ltd', regulator: 'SEBI', country: 'India' },
]

const TRADER_NAMES = [
  'Arjun Mehta', 'Priya Sharma', 'Rohit Gupta', 'Sneha Patel',
  'Vikram Singh', 'Kavya Reddy', 'Amit Joshi', 'Neha Agarwal',
  'Suresh Kumar', 'Ananya Nair', 'Rajesh Verma', 'Pooja Iyer',
  'Harsh Malhotra', 'Divya Kapoor', 'Sanjay Rao', 'Meera Pillai',
  'Aditya Bansal', 'Ritu Chandra', 'Deepak Tiwari', 'Shreya Das',
]

// ─── Deterministic pseudo-random (seeded) ────────────────────────────────────
let seed = 42
function rand(min: number, max: number): number {
  seed = (seed * 1664525 + 1013904223) & 0xffffffff
  const t = ((seed >>> 0) / 0xffffffff)
  return min + t * (max - min)
}
function randInt(min: number, max: number): number {
  return Math.floor(rand(min, max))
}
function pick<T>(arr: T[]): T {
  return arr[randInt(0, arr.length)]
}
function uuid(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = randInt(0, 16)
    return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16)
  })
}
function pastDate(minutesAgo: number): string {
  return new Date(Date.now() - minutesAgo * 60000).toISOString()
}

// =============================================================================
// BROKERS
// =============================================================================
export function generateBrokers(): Broker[] {
  seed = 100
  return BROKER_NAMES.map((b, i) => ({
    id: uuid(),
    code: b.code,
    name: b.name,
    license_number: `SEBI/MB/${2018 + i}/0${1234 + i}`,
    regulator: b.regulator,
    country: b.country,
    max_gross_exposure: rand(500_000_000, 2_000_000_000),
    max_net_exposure: rand(200_000_000, 800_000_000),
    max_daily_loss: rand(10_000_000, 50_000_000),
    max_leverage: rand(5, 20),
    margin_call_threshold: 0.80,
    is_active: i < 4,
    contact_email: `compliance@${b.code.toLowerCase()}.in`,
    created_at: pastDate(randInt(500, 2000) * 60),
    updated_at: pastDate(randInt(10, 200) * 60),
  }))
}

// =============================================================================
// TRADERS
// =============================================================================
export function generateTraders(brokers: Broker[]): Trader[] {
  seed = 200
  return TRADER_NAMES.map((name, i) => {
    const broker = brokers[i % brokers.length]
    const dailyPnL = rand(-2_500_000, 1_800_000)
    const marginUsed = rand(1_000_000, 8_000_000)
    const marginAvailable = rand(500_000, 4_000_000)
    const grossExposure = rand(5_000_000, 50_000_000)
    const riskScore = rand(5, 95)

    return {
      id: uuid(),
      broker_id: broker.id,
      trader_code: `TRD${String(i + 1).padStart(4, '0')}`,
      full_name: name,
      email: `${name.toLowerCase().replace(' ', '.')}@trading.in`,
      max_position_size: rand(5_000_000, 20_000_000),
      max_daily_loss: rand(500_000, 3_000_000),
      max_leverage: rand(3, 10),
      current_pnl: rand(-5_000_000, 5_000_000),
      daily_pnl: dailyPnL,
      gross_exposure: grossExposure,
      net_exposure: rand(-grossExposure / 2, grossExposure / 2),
      margin_used: marginUsed,
      margin_available: marginAvailable,
      risk_score: riskScore,
      is_active: true,
      is_suspended: riskScore > 90,
      created_at: pastDate(randInt(200, 1000) * 60),
      updated_at: pastDate(randInt(1, 60)),
      broker_code: broker.code,
      broker_name: broker.name,
    }
  })
}

// =============================================================================
// TRADES
// =============================================================================
export function generateTrades(traders: Trader[]): Trade[] {
  seed = 300
  return Array.from({ length: 120 }, (_, i) => {
    const trader = traders[i % traders.length]
    const instrument = pick(INSTRUMENTS)
    const price = rand(100, 5000)
    const qty = rand(10, 500)
    const isFlagged = rand(0, 1) > 0.85
    const status: Trade['status'] = pick(['executed', 'executed', 'executed', 'cancelled', 'failed'])
    const latency = randInt(2, 850)

    return {
      id: uuid(),
      broker_id: trader.broker_id,
      trader_id: trader.id,
      instrument,
      exchange: pick(EXCHANGES),
      side: pick(['buy', 'sell']) as Trade['side'],
      quantity: qty,
      price,
      notional_value: price * qty,
      status,
      order_id: `ORD${String(randInt(100000, 999999))}`,
      execution_id: status === 'executed' ? `EXE${String(randInt(100000, 999999))}` : '',
      order_placed_at: pastDate(randInt(1, 1440)),
      order_executed_at: status === 'executed' ? pastDate(randInt(1, 1440)) : undefined,
      execution_latency_ms: status === 'executed' ? latency : undefined,
      is_flagged: isFlagged,
      flag_reason: isFlagged ? pick([
        'Abnormal volume detected',
        'Wash trading pattern',
        'Spoofing detected',
        'Pump & dump pattern',
      ]) : undefined,
      created_at: pastDate(randInt(1, 1440)),
      trader_code: trader.trader_code,
      broker_code: trader.broker_code,
    }
  })
}

// =============================================================================
// POSITIONS
// =============================================================================
export function generatePositions(traders: Trader[]): Position[] {
  seed = 350
  return Array.from({ length: 60 }, (_, i) => {
    const trader = traders[i % traders.length]
    const entryPrice = rand(100, 4000)
    const currentPrice = entryPrice * (1 + rand(-0.08, 0.12))
    const qty = rand(10, 300)
    const side: TradeSide = pick(['buy', 'sell']) as any
    const unrealizedPnl = side === 'buy'
      ? (currentPrice - entryPrice) * qty
      : (entryPrice - currentPrice) * qty

    return {
      id: uuid(),
      broker_id: trader.broker_id,
      trader_id: trader.id,
      instrument: pick(INSTRUMENTS),
      exchange: pick(EXCHANGES),
      side,
      quantity: qty,
      avg_entry_price: entryPrice,
      current_price: currentPrice,
      notional_value: currentPrice * qty,
      unrealized_pnl: unrealizedPnl,
      realized_pnl: rand(-200_000, 300_000),
      margin_required: currentPrice * qty * 0.20,
      leverage: rand(1, 10),
      status: 'open',
      opened_at: pastDate(randInt(10, 480)),
      liquidation_price: side === 'buy' ? entryPrice * 0.85 : entryPrice * 1.15,
      created_at: pastDate(randInt(10, 480)),
      updated_at: pastDate(randInt(1, 30)),
    }
  })
}

// =============================================================================
// ALERTS
// =============================================================================
export function generateAlerts(traders: Trader[]): Alert[] {
  seed = 400
  const categories = ['RISK_LIMIT', 'SURVEILLANCE', 'INFRA', 'MARGIN_CALL', 'EXPOSURE']
  const alertDefs = [
    {
      severity: 'critical' as const,
      category: 'MARGIN_CALL',
      title: (t: Trader) => `Margin Call: ${t.trader_code} (${Math.round(rand(85, 99))}% utilization)`,
      desc: (t: Trader) => `Trader ${t.full_name} has exceeded the 80% margin utilization threshold.`,
    },
    {
      severity: 'critical' as const,
      category: 'SURVEILLANCE',
      title: (t: Trader) => `Critical: Wash Trading Detected — ${pick(INSTRUMENTS)}`,
      desc: (t: Trader) => `Systematic buy/sell offsetting activity detected for trader ${t.full_name} over a 30-minute window.`,
    },
    {
      severity: 'medium' as const,
      category: 'RISK_LIMIT',
      title: (t: Trader) => `Daily Loss Limit: ${t.trader_code} at ${Math.round(rand(70, 89))}%`,
      desc: (t: Trader) => `Trader ${t.full_name} daily P&L approaching configured loss limit.`,
    },
    {
      severity: 'medium' as const,
      category: 'SURVEILLANCE',
      title: () => `Abnormal Volume: ${pick(INSTRUMENTS)} (Z=${rand(3.1, 5.8).toFixed(2)})`,
      desc: (t: Trader) => `Trader ${t.full_name} executed a trade ${rand(3, 6).toFixed(1)}σ above their historical average.`,
    },
    {
      severity: 'low' as const,
      category: 'INFRA',
      title: () => `API Latency Elevated — ${pick(['NSE', 'BSE'])} Gateway`,
      desc: () => `Average order execution latency exceeded 500ms in the last 5 minutes.`,
    },
    {
      severity: 'low' as const,
      category: 'RISK_LIMIT',
      title: (t: Trader) => `Exposure Warning: ${t.trader_code} at ${Math.round(rand(60, 74))}%`,
      desc: (t: Trader) => `Gross exposure for ${t.full_name} approaching configured limit.`,
    },
  ]

  const statuses: Alert['status'][] = ['open', 'open', 'open', 'acknowledged', 'resolved']

  return Array.from({ length: 40 }, (_, i) => {
    const trader = traders[i % traders.length]
    const def = alertDefs[i % alertDefs.length]
    const status = statuses[i % statuses.length]
    const triggeredAt = pastDate(randInt(1, 480))

    return {
      id: uuid(),
      severity: def.severity,
      status,
      category: def.category,
      title: def.title(trader),
      description: def.desc(trader),
      broker_id: trader.broker_id,
      trader_id: trader.id,
      payload: { risk_score: rand(60, 98), threshold: 80 },
      signature: `hmac-${uuid().replace(/-/g, '').slice(0, 32)}`,
      triggered_at: triggeredAt,
      acknowledged_at: status !== 'open' ? pastDate(randInt(1, 60)) : undefined,
      resolved_at: status === 'resolved' ? pastDate(randInt(1, 30)) : undefined,
      source_service: pick(['risk-engine-service', 'surveillance-service', 'monitoring-service']),
      rule_id: pick(['MARGIN_CALL_THRESHOLD', 'WASH_TRADING_001', 'ABNORMAL_VOLUME_001', 'DAILY_LOSS_LIMIT', 'SPOOFING_001']),
      created_at: triggeredAt,
      broker_code: trader.broker_code,
      trader_code: trader.trader_code,
    }
  })
}

// =============================================================================
// AUDIT LOGS
// =============================================================================
export function generateAuditLogs(): AuditLog[] {
  seed = 500
  const actions = [
    'USER_LOGIN', 'TRADE_EXECUTED', 'ALERT_GENERATED', 'ALERT_ACKNOWLEDGED',
    'POSITION_OPENED', 'POSITION_CLOSED', 'TRADER_UPDATED', 'BROKER_UPDATED',
    'SYSTEM_CONFIG_CHANGED', 'SUSPICIOUS_ACTIVITY_FLAGGED', 'RISK_LIMIT_BREACH',
  ]
  const actors = [
    { email: 'admin@rss.in', role: 'admin' as const },
    { email: 'analyst@rss.in', role: 'risk_analyst' as const },
    { email: 'compliance@rss.in', role: 'compliance_officer' as const },
  ]

  const logs: AuditLog[] = []
  let prevHash = '0000000000000000000000000000000000000000000000000000000000000000'

  for (let i = 1; i <= 60; i++) {
    const actor = actors[i % actors.length]
    const action = actions[i % actions.length]
    // Simulate hash chaining (fake hashes for display)
    const currentHash = `${uuid().replace(/-/g, '')}${uuid().replace(/-/g, '')}`.slice(0, 64)

    logs.push({
      id: i,
      sequence_num: i,
      timestamp: pastDate(randInt(1, 2880)),
      actor_id: uuid(),
      actor_email: actor.email,
      actor_role: actor.role,
      action,
      entity_type: pick(['user', 'trade', 'alert', 'trader', 'broker', 'position']),
      entity_id: uuid(),
      payload: { details: `Automated event for action ${action}` },
      ip_address: `10.${randInt(0, 255)}.${randInt(0, 255)}.${randInt(1, 254)}`,
      prev_hash: prevHash,
      current_hash: currentHash,
      signature: `sig-${currentHash.slice(0, 32)}`,
    })

    prevHash = currentHash
  }
  return logs
}

// =============================================================================
// INFRASTRUCTURE METRICS
// =============================================================================
export function generateInfraMetrics(): InfrastructureMetric[] {
  seed = 600
  const components: InfrastructureMetric['component'][] = [
    'database', 'kafka', 'redis', 'api_gateway',
    'risk_engine', 'surveillance', 'auth_service',
    'alert_service', 'exchange_connector',
  ]

  return components.map(component => {
    const cpuPct = rand(10, 85)
    const memPct = rand(20, 78)
    let status: InfrastructureMetric['status'] = 'healthy'
    if (cpuPct > 80 || memPct > 75) status = 'degraded'
    if (cpuPct > 90) status = 'critical'

    return {
      id: uuid(),
      component,
      component_id: `${component}-0`,
      status,
      cpu_percent: cpuPct,
      memory_percent: memPct,
      disk_percent: rand(15, 60),
      latency_ms: rand(0.5, 45),
      error_rate: rand(0, 0.02),
      requests_per_sec: rand(10, 2500),
      kafka_lag: component === 'kafka' ? randInt(0, 5000) : undefined,
      connections_active: randInt(5, 150),
      collected_at: pastDate(randInt(0, 2)),
    }
  })
}

// =============================================================================
// SUSPICIOUS ACTIVITIES
// =============================================================================
export function generateSuspiciousActivities(traders: Trader[]): SuspiciousActivity[] {
  seed = 700
  const patterns: SuspiciousPattern[] = [
    'wash_trading', 'pump_and_dump', 'spoofing', 'abnormal_volume', 'circular_trading'
  ]

  return Array.from({ length: 25 }, (_, i) => {
    const trader = traders[i % traders.length]
    const pattern = patterns[i % patterns.length]
    const confidence = rand(0.55, 0.98)
    const severity: AlertSeverity = confidence > 0.80 ? 'critical' : confidence > 0.65 ? 'medium' : 'low'
    const windowStart = pastDate(randInt(30, 480))
    const windowEnd = pastDate(randInt(1, 29))

    return {
      id: uuid(),
      broker_id: trader.broker_id,
      trader_id: trader.id,
      pattern,
      severity,
      confidence_score: confidence,
      anomaly_score: rand(2.1, 8.9),
      detection_method: pick(['rule_engine', 'statistical', 'statistical']),
      rule_id: pick(['WASH_TRADING_001', 'PUMP_DUMP_001', 'SPOOFING_001', 'ABNORMAL_VOLUME_001']),
      evidence: {
        matching_trades: randInt(2, 8),
        time_window_min: 30,
        z_score: rand(2.5, 7.2),
      },
      trade_ids: Array.from({ length: randInt(2, 6) }, () => uuid()),
      time_window_start: windowStart,
      time_window_end: windowEnd,
      instruments: [pick(INSTRUMENTS), pick(INSTRUMENTS)].filter((v, i, a) => a.indexOf(v) === i),
      is_false_positive: rand(0, 1) > 0.88,
      created_at: pastDate(randInt(1, 300)),
      trader_code: trader.trader_code,
      broker_code: trader.broker_code,
    }
  })
}

// =============================================================================
// DASHBOARD SUMMARY
// =============================================================================
export function generateDashboardSummary(traders: Trader[], alerts: Alert[]): DashboardSummary {
  const openAlerts = alerts.filter(a => a.status === 'open')
  return {
    total_brokers: BROKER_NAMES.length,
    total_traders: traders.length,
    active_traders_24h: Math.floor(traders.length * 0.75),
    open_alerts_low: openAlerts.filter(a => a.severity === 'low').length,
    open_alerts_medium: openAlerts.filter(a => a.severity === 'medium').length,
    open_alerts_critical: openAlerts.filter(a => a.severity === 'critical').length,
    total_trades_last_24h: 1247,
    flagged_trades_last_24h: 38,
    system_health_pct: 96.4,
    high_risk_traders: traders.filter(t => t.risk_score > 75).length,
    suspicious_activities_24h: 14,
  }
}

// =============================================================================
// RISK SUMMARIES for leaderboard
// =============================================================================
export function generateRiskSummaries(traders: Trader[]): RiskSummary[] {
  return traders.map(t => {
    const totalMargin = t.margin_used + t.margin_available
    const marginUtilPct = totalMargin > 0 ? (t.margin_used / totalMargin) * 100 : 0
    let riskLevel: RiskSummary['risk_level'] = 'low'
    if (t.risk_score >= 76) riskLevel = 'critical'
    else if (t.risk_score >= 51) riskLevel = 'high'
    else if (t.risk_score >= 26) riskLevel = 'medium'

    return {
      trader_id: t.id,
      trader_code: t.trader_code,
      full_name: t.full_name,
      broker_code: t.broker_code ?? '',
      risk_score: t.risk_score,
      risk_level: riskLevel,
      daily_pnl: t.daily_pnl,
      gross_exposure: t.gross_exposure,
      net_exposure: t.net_exposure,
      margin_used: t.margin_used,
      margin_available: t.margin_available,
      margin_utilization_pct: marginUtilPct,
      open_positions: Math.floor(Math.random() * 8) + 1,
      today_trade_count: Math.floor(Math.random() * 40) + 1,
      alerts_24h: Math.floor(Math.random() * 5),
    }
  })
}

// ─── Historical PnL chart data ────────────────────────────────────────────────
export function generatePnLHistory(days: number = 30): Array<{ date: string; pnl: number; cumulative: number }> {
  seed = 800
  const result = []
  let cumulative = 0
  for (let i = days; i >= 0; i--) {
    const date = new Date(Date.now() - i * 86400000)
    const pnl = rand(-3_000_000, 4_500_000)
    cumulative += pnl
    result.push({
      date: date.toISOString().slice(0, 10),
      pnl,
      cumulative,
    })
  }
  return result
}

// ─── Intraday volume chart data ───────────────────────────────────────────────
export function generateIntradayVolume(): Array<{ time: string; volume: number; flagged: number }> {
  seed = 900
  const hours = Array.from({ length: 13 }, (_, i) => i + 9) // 9am to 9pm
  return hours.map(h => ({
    time: `${h.toString().padStart(2, '0')}:00`,
    volume: randInt(50, 400),
    flagged: randInt(0, 15),
  }))
}

// ─── Type helper ─────────────────────────────────────────────────────────────
type TradeSide = 'buy' | 'sell'
