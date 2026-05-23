// Package types defines all shared domain types used across microservices.
// These types represent the core domain model of the Risk Surveillance System.
package types

import (
	"time"

	"github.com/google/uuid"
)

// =============================================================================
// ENUMS
// =============================================================================

type UserRole string

const (
	RoleAdmin             UserRole = "admin"
	RoleRiskAnalyst       UserRole = "risk_analyst"
	RoleComplianceOfficer UserRole = "compliance_officer"
	RoleBrokerOperator    UserRole = "broker_operator"
)

func (r UserRole) IsValid() bool {
	switch r {
	case RoleAdmin, RoleRiskAnalyst, RoleComplianceOfficer, RoleBrokerOperator:
		return true
	}
	return false
}

type AlertSeverity string

const (
	SeverityLow      AlertSeverity = "low"
	SeverityMedium   AlertSeverity = "medium"
	SeverityCritical AlertSeverity = "critical"
)

type AlertStatus string

const (
	AlertStatusOpen         AlertStatus = "open"
	AlertStatusAcknowledged AlertStatus = "acknowledged"
	AlertStatusResolved     AlertStatus = "resolved"
	AlertStatusEscalated    AlertStatus = "escalated"
)

type TradeSide string

const (
	TradeSideBuy  TradeSide = "buy"
	TradeSideSell TradeSide = "sell"
)

type TradeStatus string

const (
	TradeStatusPending   TradeStatus = "pending"
	TradeStatusExecuted  TradeStatus = "executed"
	TradeStatusCancelled TradeStatus = "cancelled"
	TradeStatusFailed    TradeStatus = "failed"
	TradeStatusPartial   TradeStatus = "partial"
)

type PositionStatus string

const (
	PositionStatusOpen       PositionStatus = "open"
	PositionStatusClosed     PositionStatus = "closed"
	PositionStatusLiquidated PositionStatus = "liquidated"
)

type HealthStatus string

const (
	HealthStatusHealthy  HealthStatus = "healthy"
	HealthStatusDegraded HealthStatus = "degraded"
	HealthStatusCritical HealthStatus = "critical"
	HealthStatusOffline  HealthStatus = "offline"
)

type SuspiciousPattern string

const (
	PatternPumpAndDump       SuspiciousPattern = "pump_and_dump"
	PatternWashTrading       SuspiciousPattern = "wash_trading"
	PatternSpoofing          SuspiciousPattern = "spoofing"
	PatternCircularTrading   SuspiciousPattern = "circular_trading"
	PatternLayering          SuspiciousPattern = "layering"
	PatternMomentumIgnition  SuspiciousPattern = "momentum_ignition"
	PatternAbnormalVolume    SuspiciousPattern = "abnormal_volume"
	PatternInsiderPattern    SuspiciousPattern = "insider_pattern"
)

type AuditAction string

const (
	AuditUserCreated    AuditAction = "USER_CREATED"
	AuditUserUpdated    AuditAction = "USER_UPDATED"
	AuditUserDeleted    AuditAction = "USER_DELETED"
	AuditUserLogin      AuditAction = "USER_LOGIN"
	AuditUserLogout     AuditAction = "USER_LOGOUT"
	AuditBrokerCreated  AuditAction = "BROKER_CREATED"
	AuditBrokerUpdated  AuditAction = "BROKER_UPDATED"
	AuditBrokerSuspend  AuditAction = "BROKER_SUSPENDED"
	AuditTraderCreated  AuditAction = "TRADER_CREATED"
	AuditTraderUpdated  AuditAction = "TRADER_UPDATED"
	AuditTraderSuspend  AuditAction = "TRADER_SUSPENDED"
	AuditTradeExecuted  AuditAction = "TRADE_EXECUTED"
	AuditTradeCancelled AuditAction = "TRADE_CANCELLED"
	AuditTradeFailed    AuditAction = "TRADE_FAILED"
	AuditPositionOpened    AuditAction = "POSITION_OPENED"
	AuditPositionClosed    AuditAction = "POSITION_CLOSED"
	AuditPositionLiquidated AuditAction = "POSITION_LIQUIDATED"
	AuditAlertGenerated    AuditAction = "ALERT_GENERATED"
	AuditAlertAcknowledged AuditAction = "ALERT_ACKNOWLEDGED"
	AuditAlertEscalated    AuditAction = "ALERT_ESCALATED"
	AuditAlertResolved     AuditAction = "ALERT_RESOLVED"
	AuditRiskLimitBreach   AuditAction = "RISK_LIMIT_BREACH"
	AuditMarginCall        AuditAction = "MARGIN_CALL"
	AuditExposureExceeded  AuditAction = "EXPOSURE_EXCEEDED"
	AuditSuspiciousActivity AuditAction = "SUSPICIOUS_ACTIVITY_FLAGGED"
	AuditPatternDetected   AuditAction = "PATTERN_DETECTED"
	AuditSystemConfig      AuditAction = "SYSTEM_CONFIG_CHANGED"
	AuditChainVerified     AuditAction = "AUDIT_CHAIN_VERIFIED"
	AuditChainViolated     AuditAction = "AUDIT_CHAIN_VIOLATED"
)

// =============================================================================
// DOMAIN ENTITIES
// =============================================================================

// User represents a system user with RBAC role.
type User struct {
	ID             uuid.UUID  `json:"id" db:"id"`
	Email          string     `json:"email" db:"email"`
	PasswordHash   string     `json:"-" db:"password_hash"`
	FullName       string     `json:"full_name" db:"full_name"`
	Role           UserRole   `json:"role" db:"role"`
	BrokerID       *uuid.UUID `json:"broker_id,omitempty" db:"broker_id"`
	IsActive       bool       `json:"is_active" db:"is_active"`
	MFAEnabled     bool       `json:"mfa_enabled" db:"mfa_enabled"`
	LastLoginAt    *time.Time `json:"last_login_at,omitempty" db:"last_login_at"`
	FailedAttempts int        `json:"failed_attempts" db:"failed_attempts"`
	LockedUntil    *time.Time `json:"locked_until,omitempty" db:"locked_until"`
	CreatedAt      time.Time  `json:"created_at" db:"created_at"`
	UpdatedAt      time.Time  `json:"updated_at" db:"updated_at"`
}

// Broker represents a registered brokerage firm.
type Broker struct {
	ID                   uuid.UUID  `json:"id" db:"id"`
	Code                 string     `json:"code" db:"code"`
	Name                 string     `json:"name" db:"name"`
	LicenseNumber        string     `json:"license_number" db:"license_number"`
	Regulator            string     `json:"regulator" db:"regulator"`
	Country              string     `json:"country" db:"country"`
	MaxGrossExposure     float64    `json:"max_gross_exposure" db:"max_gross_exposure"`
	MaxNetExposure       float64    `json:"max_net_exposure" db:"max_net_exposure"`
	MaxDailyLoss         float64    `json:"max_daily_loss" db:"max_daily_loss"`
	MaxLeverage          float64    `json:"max_leverage" db:"max_leverage"`
	MarginCallThreshold  float64    `json:"margin_call_threshold" db:"margin_call_threshold"`
	IsActive             bool       `json:"is_active" db:"is_active"`
	SuspendedAt          *time.Time `json:"suspended_at,omitempty" db:"suspended_at"`
	SuspensionReason     string     `json:"suspension_reason,omitempty" db:"suspension_reason"`
	ContactEmail         string     `json:"contact_email" db:"contact_email"`
	CreatedAt            time.Time  `json:"created_at" db:"created_at"`
	UpdatedAt            time.Time  `json:"updated_at" db:"updated_at"`
}

// Trader represents an individual trader associated with a broker.
type Trader struct {
	ID                 uuid.UUID  `json:"id" db:"id"`
	BrokerID           uuid.UUID  `json:"broker_id" db:"broker_id"`
	TraderCode         string     `json:"trader_code" db:"trader_code"`
	FullName           string     `json:"full_name" db:"full_name"`
	Email              string     `json:"email" db:"email"`
	MaxPositionSize    float64    `json:"max_position_size" db:"max_position_size"`
	MaxDailyLoss       float64    `json:"max_daily_loss" db:"max_daily_loss"`
	MaxLeverage        float64    `json:"max_leverage" db:"max_leverage"`
	CurrentPnL         float64    `json:"current_pnl" db:"current_pnl"`
	DailyPnL           float64    `json:"daily_pnl" db:"daily_pnl"`
	GrossExposure      float64    `json:"gross_exposure" db:"gross_exposure"`
	NetExposure        float64    `json:"net_exposure" db:"net_exposure"`
	MarginUsed         float64    `json:"margin_used" db:"margin_used"`
	MarginAvailable    float64    `json:"margin_available" db:"margin_available"`
	RiskScore          float64    `json:"risk_score" db:"risk_score"`
	IsActive           bool       `json:"is_active" db:"is_active"`
	IsSuspended        bool       `json:"is_suspended" db:"is_suspended"`
	SuspendedAt        *time.Time `json:"suspended_at,omitempty" db:"suspended_at"`
	CreatedAt          time.Time  `json:"created_at" db:"created_at"`
	UpdatedAt          time.Time  `json:"updated_at" db:"updated_at"`
}

// Trade represents a single trade execution.
type Trade struct {
	ID                 uuid.UUID   `json:"id" db:"id"`
	BrokerID           uuid.UUID   `json:"broker_id" db:"broker_id"`
	TraderID           uuid.UUID   `json:"trader_id" db:"trader_id"`
	Instrument         string      `json:"instrument" db:"instrument"`
	Exchange           string      `json:"exchange" db:"exchange"`
	Side               TradeSide   `json:"side" db:"side"`
	Quantity           float64     `json:"quantity" db:"quantity"`
	Price              float64     `json:"price" db:"price"`
	NotionalValue      float64     `json:"notional_value" db:"notional_value"`
	Status             TradeStatus `json:"status" db:"status"`
	OrderID            string      `json:"order_id" db:"order_id"`
	ExecutionID        string      `json:"execution_id" db:"execution_id"`
	OrderPlacedAt      time.Time   `json:"order_placed_at" db:"order_placed_at"`
	OrderExecutedAt    *time.Time  `json:"order_executed_at,omitempty" db:"order_executed_at"`
	ExecutionLatencyMs *int        `json:"execution_latency_ms,omitempty" db:"execution_latency_ms"`
	IsFlagged          bool        `json:"is_flagged" db:"is_flagged"`
	FlagReason         string      `json:"flag_reason,omitempty" db:"flag_reason"`
	CreatedAt          time.Time   `json:"created_at" db:"created_at"`
}

// Position represents an open trading position.
type Position struct {
	ID              uuid.UUID      `json:"id" db:"id"`
	BrokerID        uuid.UUID      `json:"broker_id" db:"broker_id"`
	TraderID        uuid.UUID      `json:"trader_id" db:"trader_id"`
	Instrument      string         `json:"instrument" db:"instrument"`
	Exchange        string         `json:"exchange" db:"exchange"`
	Side            TradeSide      `json:"side" db:"side"`
	Quantity        float64        `json:"quantity" db:"quantity"`
	AvgEntryPrice   float64        `json:"avg_entry_price" db:"avg_entry_price"`
	CurrentPrice    float64        `json:"current_price" db:"current_price"`
	NotionalValue   float64        `json:"notional_value" db:"notional_value"`
	UnrealizedPnL   float64        `json:"unrealized_pnl" db:"unrealized_pnl"`
	RealizedPnL     float64        `json:"realized_pnl" db:"realized_pnl"`
	MarginRequired  float64        `json:"margin_required" db:"margin_required"`
	Leverage        float64        `json:"leverage" db:"leverage"`
	Status          PositionStatus `json:"status" db:"status"`
	OpenedAt        time.Time      `json:"opened_at" db:"opened_at"`
	ClosedAt        *time.Time     `json:"closed_at,omitempty" db:"closed_at"`
	LiquidationPrice float64       `json:"liquidation_price" db:"liquidation_price"`
	CreatedAt       time.Time      `json:"created_at" db:"created_at"`
	UpdatedAt       time.Time      `json:"updated_at" db:"updated_at"`
}

// Alert represents a generated risk or surveillance alert.
type Alert struct {
	ID              uuid.UUID     `json:"id" db:"id"`
	Severity        AlertSeverity `json:"severity" db:"severity"`
	Status          AlertStatus   `json:"status" db:"status"`
	Category        string        `json:"category" db:"category"`
	Title           string        `json:"title" db:"title"`
	Description     string        `json:"description" db:"description"`
	BrokerID        *uuid.UUID    `json:"broker_id,omitempty" db:"broker_id"`
	TraderID        *uuid.UUID    `json:"trader_id,omitempty" db:"trader_id"`
	TradeID         *uuid.UUID    `json:"trade_id,omitempty" db:"trade_id"`
	PayloadJSON     interface{}   `json:"payload" db:"payload_json"`
	Signature       string        `json:"signature" db:"signature"`
	TriggeredAt     time.Time     `json:"triggered_at" db:"triggered_at"`
	AcknowledgedAt  *time.Time    `json:"acknowledged_at,omitempty" db:"acknowledged_at"`
	AcknowledgedBy  *uuid.UUID    `json:"acknowledged_by,omitempty" db:"acknowledged_by"`
	ResolvedAt      *time.Time    `json:"resolved_at,omitempty" db:"resolved_at"`
	SourceService   string        `json:"source_service" db:"source_service"`
	RuleID          string        `json:"rule_id,omitempty" db:"rule_id"`
	CreatedAt       time.Time     `json:"created_at" db:"created_at"`
}

// AuditLog represents one entry in the tamper-proof hash chain.
type AuditLog struct {
	ID          int64       `json:"id" db:"id"`
	SequenceNum int64       `json:"sequence_num" db:"sequence_num"`
	Timestamp   time.Time   `json:"timestamp" db:"timestamp"`
	ActorID     *uuid.UUID  `json:"actor_id,omitempty" db:"actor_id"`
	ActorEmail  string      `json:"actor_email" db:"actor_email"`
	ActorRole   *UserRole   `json:"actor_role,omitempty" db:"actor_role"`
	Action      AuditAction `json:"action" db:"action"`
	EntityType  string      `json:"entity_type" db:"entity_type"`
	EntityID    *uuid.UUID  `json:"entity_id,omitempty" db:"entity_id"`
	PayloadJSON interface{} `json:"payload" db:"payload_json"`
	IPAddress   string      `json:"ip_address" db:"ip_address"`
	PrevHash    string      `json:"prev_hash" db:"prev_hash"`
	CurrentHash string      `json:"current_hash" db:"current_hash"`
	Signature   string      `json:"signature" db:"signature"`
	LogDate     time.Time   `json:"log_date" db:"log_date"`
}

// InfrastructureMetric represents a health snapshot of a system component.
type InfrastructureMetric struct {
	ID                uuid.UUID    `json:"id" db:"id"`
	Component         string       `json:"component" db:"component"`
	ComponentID       string       `json:"component_id" db:"component_id"`
	Status            HealthStatus `json:"status" db:"status"`
	CPUPercent        *float64     `json:"cpu_percent,omitempty" db:"cpu_percent"`
	MemoryPercent     *float64     `json:"memory_percent,omitempty" db:"memory_percent"`
	DiskPercent       *float64     `json:"disk_percent,omitempty" db:"disk_percent"`
	LatencyMs         *float64     `json:"latency_ms,omitempty" db:"latency_ms"`
	ErrorRate         *float64     `json:"error_rate,omitempty" db:"error_rate"`
	RequestsPerSec    *float64     `json:"requests_per_sec,omitempty" db:"requests_per_sec"`
	KafkaLag          *int64       `json:"kafka_lag,omitempty" db:"kafka_lag"`
	ConnectionsActive *int         `json:"connections_active,omitempty" db:"connections_active"`
	CollectedAt       time.Time    `json:"collected_at" db:"collected_at"`
}

// SuspiciousActivity represents a flagged trading pattern.
type SuspiciousActivity struct {
	ID              uuid.UUID         `json:"id" db:"id"`
	BrokerID        uuid.UUID         `json:"broker_id" db:"broker_id"`
	TraderID        uuid.UUID         `json:"trader_id" db:"trader_id"`
	Pattern         SuspiciousPattern `json:"pattern" db:"pattern"`
	Severity        AlertSeverity     `json:"severity" db:"severity"`
	ConfidenceScore float64           `json:"confidence_score" db:"confidence_score"`
	AnomalyScore    float64           `json:"anomaly_score" db:"anomaly_score"`
	DetectionMethod string            `json:"detection_method" db:"detection_method"`
	RuleID          string            `json:"rule_id" db:"rule_id"`
	EvidenceJSON    interface{}       `json:"evidence" db:"evidence_json"`
	TradeIDs        []uuid.UUID       `json:"trade_ids" db:"trade_ids"`
	TimeWindowStart time.Time         `json:"time_window_start" db:"time_window_start"`
	TimeWindowEnd   time.Time         `json:"time_window_end" db:"time_window_end"`
	Instruments     []string          `json:"instruments" db:"instruments"`
	IsFalsePositive bool              `json:"is_false_positive" db:"is_false_positive"`
	AlertID         *uuid.UUID        `json:"alert_id,omitempty" db:"alert_id"`
	CreatedAt       time.Time         `json:"created_at" db:"created_at"`
}

// =============================================================================
// KAFKA EVENT TYPES
// =============================================================================

// KafkaTopics lists all Kafka topic names used in the system.
var KafkaTopics = struct {
	TradeExecuted        string
	RiskScoreUpdated     string
	AlertGenerated       string
	AuditLogEntry        string
	InfraMetricCollected string
	SurveillanceFlag     string
	PositionUpdated      string
}{
	TradeExecuted:        "trade.executed",
	RiskScoreUpdated:     "risk.score.updated",
	AlertGenerated:       "alert.generated",
	AuditLogEntry:        "audit.log.entry",
	InfraMetricCollected: "infra.metric.collected",
	SurveillanceFlag:     "surveillance.flag",
	PositionUpdated:      "position.updated",
}

// TradeExecutedEvent is published when a trade is confirmed.
type TradeExecutedEvent struct {
	EventID   uuid.UUID `json:"event_id"`
	Timestamp time.Time `json:"timestamp"`
	Trade     Trade     `json:"trade"`
	TraderID  uuid.UUID `json:"trader_id"`
	BrokerID  uuid.UUID `json:"broker_id"`
}

// RiskScoreUpdatedEvent is published when trader risk is recalculated.
type RiskScoreUpdatedEvent struct {
	EventID         uuid.UUID `json:"event_id"`
	Timestamp       time.Time `json:"timestamp"`
	TraderID        uuid.UUID `json:"trader_id"`
	BrokerID        uuid.UUID `json:"broker_id"`
	PreviousScore   float64   `json:"previous_score"`
	NewScore        float64   `json:"new_score"`
	Trigger         string    `json:"trigger"` // what caused the recalc
	GrossExposure   float64   `json:"gross_exposure"`
	NetExposure     float64   `json:"net_exposure"`
	MarginUsed      float64   `json:"margin_used"`
	DailyPnL        float64   `json:"daily_pnl"`
}

// AlertGeneratedEvent is published when a new alert is created.
type AlertGeneratedEvent struct {
	EventID   uuid.UUID `json:"event_id"`
	Timestamp time.Time `json:"timestamp"`
	Alert     Alert     `json:"alert"`
}

// SurveillanceFlagEvent is published when suspicious activity is detected.
type SurveillanceFlagEvent struct {
	EventID    uuid.UUID          `json:"event_id"`
	Timestamp  time.Time          `json:"timestamp"`
	Activity   SuspiciousActivity `json:"activity"`
}

// AuditLogEntryEvent carries an audit record for the audit service.
type AuditLogEntryEvent struct {
	EventID     uuid.UUID   `json:"event_id"`
	Timestamp   time.Time   `json:"timestamp"`
	ActorID     *uuid.UUID  `json:"actor_id,omitempty"`
	ActorEmail  string      `json:"actor_email"`
	ActorRole   *UserRole   `json:"actor_role,omitempty"`
	Action      AuditAction `json:"action"`
	EntityType  string      `json:"entity_type"`
	EntityID    *uuid.UUID  `json:"entity_id,omitempty"`
	PayloadJSON interface{} `json:"payload"`
	IPAddress   string      `json:"ip_address"`
}

// =============================================================================
// API REQUEST/RESPONSE TYPES
// =============================================================================

// APIResponse is the standard envelope for all API responses.
type APIResponse struct {
	Success bool        `json:"success"`
	Data    interface{} `json:"data,omitempty"`
	Error   *APIError   `json:"error,omitempty"`
	Meta    *PageMeta   `json:"meta,omitempty"`
}

// APIError represents a structured error response.
type APIError struct {
	Code    string `json:"code"`
	Message string `json:"message"`
	Details string `json:"details,omitempty"`
}

// PageMeta contains pagination metadata.
type PageMeta struct {
	Page       int   `json:"page"`
	PageSize   int   `json:"page_size"`
	TotalCount int64 `json:"total_count"`
	TotalPages int   `json:"total_pages"`
}

// LoginRequest carries credentials for authentication.
type LoginRequest struct {
	Email    string `json:"email" validate:"required,email"`
	Password string `json:"password" validate:"required,min=8"`
}

// LoginResponse returns tokens on successful authentication.
type LoginResponse struct {
	AccessToken  string    `json:"access_token"`
	RefreshToken string    `json:"refresh_token"`
	ExpiresAt    time.Time `json:"expires_at"`
	User         User      `json:"user"`
}

// JWTClaims is the payload carried in JWT access tokens.
type JWTClaims struct {
	UserID   uuid.UUID `json:"user_id"`
	Email    string    `json:"email"`
	Role     UserRole  `json:"role"`
	BrokerID *uuid.UUID `json:"broker_id,omitempty"`
}

// RiskSummary aggregates real-time risk metrics for a trader.
type RiskSummary struct {
	TraderID        uuid.UUID `json:"trader_id"`
	TraderCode      string    `json:"trader_code"`
	FullName        string    `json:"full_name"`
	BrokerCode      string    `json:"broker_code"`
	RiskScore       float64   `json:"risk_score"`
	RiskLevel       string    `json:"risk_level"` // low/medium/high/critical
	DailyPnL        float64   `json:"daily_pnl"`
	GrossExposure   float64   `json:"gross_exposure"`
	NetExposure     float64   `json:"net_exposure"`
	MarginUsed      float64   `json:"margin_used"`
	MarginAvailable float64   `json:"margin_available"`
	MarginUtilPct   float64   `json:"margin_utilization_pct"`
	OpenPositions   int       `json:"open_positions"`
	TodayTradeCount int       `json:"today_trade_count"`
	Alerts24h       int       `json:"alerts_24h"`
}

// DashboardSummary is the payload for the main dashboard overview.
type DashboardSummary struct {
	TotalBrokers         int     `json:"total_brokers"`
	TotalTraders         int     `json:"total_traders"`
	ActiveTraders24h     int     `json:"active_traders_24h"`
	OpenAlertsLow        int     `json:"open_alerts_low"`
	OpenAlertsMedium     int     `json:"open_alerts_medium"`
	OpenAlertsCritical   int     `json:"open_alerts_critical"`
	TotalTradesLast24h   int     `json:"total_trades_last_24h"`
	FlaggedTradesLast24h int     `json:"flagged_trades_last_24h"`
	SystemHealthPct      float64 `json:"system_health_pct"`
	HighRiskTraders      int     `json:"high_risk_traders"`
	SuspiciousActivities24h int  `json:"suspicious_activities_24h"`
}

// WebSocketMessage is the envelope for all WebSocket push messages.
type WebSocketMessage struct {
	Type      string      `json:"type"`   // "risk_update", "alert", "metric", "surveillance"
	Timestamp time.Time   `json:"ts"`
	Payload   interface{} `json:"payload"`
}
