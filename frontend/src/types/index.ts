// =============================================================================
// Shared TypeScript types for the RSS frontend
// Mirrors the backend Go types for type-safe API consumption
// =============================================================================

export type UserRole = 'admin' | 'risk_analyst' | 'compliance_officer' | 'broker_operator'
export type AlertSeverity = 'low' | 'medium' | 'critical'
export type AlertStatus = 'open' | 'acknowledged' | 'resolved' | 'escalated'
export type TradeSide = 'buy' | 'sell'
export type TradeStatus = 'pending' | 'executed' | 'cancelled' | 'failed' | 'partial'
export type PositionStatus = 'open' | 'closed' | 'liquidated'
export type HealthStatus = 'healthy' | 'degraded' | 'critical' | 'offline'
export type RiskLevel = 'low' | 'medium' | 'high' | 'critical'
export type SuspiciousPattern =
  | 'pump_and_dump'
  | 'wash_trading'
  | 'spoofing'
  | 'circular_trading'
  | 'layering'
  | 'momentum_ignition'
  | 'abnormal_volume'
  | 'insider_pattern'

// -----------------------------------------------------------------------------
// Auth
// -----------------------------------------------------------------------------

export interface User {
  id: string
  email: string
  full_name: string
  role: UserRole
  broker_id?: string
  is_active: boolean
  last_login_at?: string
  created_at: string
}

export interface LoginRequest {
  email: string
  password: string
}

export interface LoginResponse {
  access_token: string
  refresh_token: string
  expires_at: string
  user: User
}

// -----------------------------------------------------------------------------
// Brokers
// -----------------------------------------------------------------------------

export interface Broker {
  id: string
  code: string
  name: string
  license_number: string
  regulator: string
  country: string
  max_gross_exposure: number
  max_net_exposure: number
  max_daily_loss: number
  max_leverage: number
  margin_call_threshold: number
  is_active: boolean
  suspended_at?: string
  contact_email: string
  created_at: string
  updated_at: string
}

// -----------------------------------------------------------------------------
// Traders
// -----------------------------------------------------------------------------

export interface Trader {
  id: string
  broker_id: string
  trader_code: string
  full_name: string
  email: string
  max_position_size: number
  max_daily_loss: number
  max_leverage: number
  current_pnl: number
  daily_pnl: number
  gross_exposure: number
  net_exposure: number
  margin_used: number
  margin_available: number
  risk_score: number
  is_active: boolean
  is_suspended: boolean
  created_at: string
  updated_at: string
  // Joined fields
  broker_code?: string
  broker_name?: string
}

// -----------------------------------------------------------------------------
// Trades
// -----------------------------------------------------------------------------

export interface Trade {
  id: string
  broker_id: string
  trader_id: string
  instrument: string
  exchange: string
  side: TradeSide
  quantity: number
  price: number
  notional_value: number
  status: TradeStatus
  order_id: string
  execution_id: string
  order_placed_at: string
  order_executed_at?: string
  execution_latency_ms?: number
  is_flagged: boolean
  flag_reason?: string
  created_at: string
  // Joined fields
  trader_code?: string
  broker_code?: string
}

// -----------------------------------------------------------------------------
// Positions
// -----------------------------------------------------------------------------

export interface Position {
  id: string
  broker_id: string
  trader_id: string
  instrument: string
  exchange: string
  side: TradeSide
  quantity: number
  avg_entry_price: number
  current_price: number
  notional_value: number
  unrealized_pnl: number
  realized_pnl: number
  margin_required: number
  leverage: number
  status: PositionStatus
  opened_at: string
  closed_at?: string
  liquidation_price: number
  created_at: string
}

// -----------------------------------------------------------------------------
// Alerts
// -----------------------------------------------------------------------------

export interface Alert {
  id: string
  severity: AlertSeverity
  status: AlertStatus
  category: string
  title: string
  description: string
  broker_id?: string
  trader_id?: string
  trade_id?: string
  payload: Record<string, unknown>
  signature: string
  triggered_at: string
  acknowledged_at?: string
  resolved_at?: string
  source_service: string
  rule_id?: string
  created_at: string
  // Joined
  broker_code?: string
  trader_code?: string
}

// -----------------------------------------------------------------------------
// Audit Logs
// -----------------------------------------------------------------------------

export interface AuditLog {
  id: number
  sequence_num: number
  timestamp: string
  actor_id?: string
  actor_email: string
  actor_role?: UserRole
  action: string
  entity_type: string
  entity_id?: string
  payload: Record<string, unknown>
  ip_address: string
  prev_hash: string
  current_hash: string
  signature: string
}

export interface AuditChainVerificationResult {
  valid: boolean
  entries_checked: number
  broken_at?: number
  message: string
}

// -----------------------------------------------------------------------------
// Infrastructure
// -----------------------------------------------------------------------------

export type InfraComponent =
  | 'database'
  | 'kafka'
  | 'redis'
  | 'api_gateway'
  | 'risk_engine'
  | 'surveillance'
  | 'auth_service'
  | 'alert_service'
  | 'exchange_connector'

export interface InfrastructureMetric {
  id: string
  component: InfraComponent
  component_id: string
  status: HealthStatus
  cpu_percent?: number
  memory_percent?: number
  disk_percent?: number
  latency_ms?: number
  error_rate?: number
  requests_per_sec?: number
  kafka_lag?: number
  connections_active?: number
  collected_at: string
}

// -----------------------------------------------------------------------------
// Suspicious Activity
// -----------------------------------------------------------------------------

export interface SuspiciousActivity {
  id: string
  broker_id: string
  trader_id: string
  pattern: SuspiciousPattern
  severity: AlertSeverity
  confidence_score: number
  anomaly_score?: number
  detection_method: string
  rule_id: string
  evidence: Record<string, unknown>
  trade_ids: string[]
  time_window_start: string
  time_window_end: string
  instruments: string[]
  is_false_positive: boolean
  alert_id?: string
  created_at: string
  // Joined
  trader_code?: string
  broker_code?: string
}

// -----------------------------------------------------------------------------
// Dashboard
// -----------------------------------------------------------------------------

export interface DashboardSummary {
  total_brokers: number
  total_traders: number
  active_traders_24h: number
  open_alerts_low: number
  open_alerts_medium: number
  open_alerts_critical: number
  total_trades_last_24h: number
  flagged_trades_last_24h: number
  system_health_pct: number
  high_risk_traders: number
  suspicious_activities_24h: number
}

export interface RiskSummary {
  trader_id: string
  trader_code: string
  full_name: string
  broker_code: string
  risk_score: number
  risk_level: RiskLevel
  daily_pnl: number
  gross_exposure: number
  net_exposure: number
  margin_used: number
  margin_available: number
  margin_utilization_pct: number
  open_positions: number
  today_trade_count: number
  alerts_24h: number
}

// -----------------------------------------------------------------------------
// API
// -----------------------------------------------------------------------------

export interface APIResponse<T> {
  success: boolean
  data?: T
  error?: { code: string; message: string; details?: string }
  meta?: { page: number; page_size: number; total_count: number; total_pages: number }
}

// -----------------------------------------------------------------------------
// WebSocket Messages
// -----------------------------------------------------------------------------

export type WebSocketMessageType = 'risk_update' | 'alert' | 'metric' | 'surveillance' | 'heartbeat'

export interface WebSocketMessage<T = unknown> {
  type: WebSocketMessageType
  ts: string
  payload: T
}
