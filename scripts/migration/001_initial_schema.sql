-- =============================================================================
-- Real-Time Broker Risk & Surveillance System
-- Database Schema - Initial Migration
-- Version: 1.0.0
-- =============================================================================

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "pg_stat_statements";

-- =============================================================================
-- ENUMS
-- =============================================================================

CREATE TYPE user_role AS ENUM (
    'admin',
    'risk_analyst',
    'compliance_officer',
    'broker_operator'
);

CREATE TYPE alert_severity AS ENUM ('low', 'medium', 'critical');
CREATE TYPE alert_status AS ENUM ('open', 'acknowledged', 'resolved', 'escalated');
CREATE TYPE trade_side AS ENUM ('buy', 'sell');
CREATE TYPE trade_status AS ENUM ('pending', 'executed', 'cancelled', 'failed', 'partial');
CREATE TYPE position_status AS ENUM ('open', 'closed', 'liquidated');
CREATE TYPE infra_component AS ENUM (
    'database', 'kafka', 'redis', 'api_gateway',
    'risk_engine', 'surveillance', 'auth_service',
    'alert_service', 'exchange_connector'
);
CREATE TYPE health_status AS ENUM ('healthy', 'degraded', 'critical', 'offline');
CREATE TYPE suspicious_pattern AS ENUM (
    'pump_and_dump', 'wash_trading', 'spoofing',
    'circular_trading', 'layering', 'momentum_ignition',
    'quote_stuffing', 'insider_pattern', 'abnormal_volume'
);
CREATE TYPE audit_action AS ENUM (
    'USER_CREATED', 'USER_UPDATED', 'USER_DELETED', 'USER_LOGIN', 'USER_LOGOUT',
    'BROKER_CREATED', 'BROKER_UPDATED', 'BROKER_SUSPENDED',
    'TRADER_CREATED', 'TRADER_UPDATED', 'TRADER_SUSPENDED',
    'TRADE_EXECUTED', 'TRADE_CANCELLED', 'TRADE_FAILED',
    'POSITION_OPENED', 'POSITION_CLOSED', 'POSITION_LIQUIDATED',
    'ALERT_GENERATED', 'ALERT_ACKNOWLEDGED', 'ALERT_ESCALATED', 'ALERT_RESOLVED',
    'RISK_LIMIT_BREACH', 'MARGIN_CALL', 'EXPOSURE_EXCEEDED',
    'SUSPICIOUS_ACTIVITY_FLAGGED', 'PATTERN_DETECTED',
    'SYSTEM_CONFIG_CHANGED', 'AUDIT_CHAIN_VERIFIED', 'AUDIT_CHAIN_VIOLATED'
);

-- =============================================================================
-- TABLE: users
-- =============================================================================

CREATE TABLE users (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email           VARCHAR(255) NOT NULL UNIQUE,
    password_hash   VARCHAR(255) NOT NULL,  -- bcrypt
    full_name       VARCHAR(255) NOT NULL,
    role            user_role NOT NULL DEFAULT 'risk_analyst',
    broker_id       UUID,  -- NULL for admin/compliance roles
    is_active       BOOLEAN NOT NULL DEFAULT true,
    mfa_enabled     BOOLEAN NOT NULL DEFAULT false,
    mfa_secret      VARCHAR(64),
    last_login_at   TIMESTAMPTZ,
    last_login_ip   INET,
    failed_attempts INTEGER NOT NULL DEFAULT 0,
    locked_until    TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_role ON users(role);
CREATE INDEX idx_users_broker_id ON users(broker_id);
CREATE INDEX idx_users_is_active ON users(is_active);

-- =============================================================================
-- TABLE: refresh_tokens
-- =============================================================================

CREATE TABLE refresh_tokens (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash  VARCHAR(64) NOT NULL UNIQUE,  -- SHA-256 of the raw token
    expires_at  TIMESTAMPTZ NOT NULL,
    revoked     BOOLEAN NOT NULL DEFAULT false,
    revoked_at  TIMESTAMPTZ,
    ip_address  INET,
    user_agent  TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_refresh_tokens_user_id ON refresh_tokens(user_id);
CREATE INDEX idx_refresh_tokens_token_hash ON refresh_tokens(token_hash);
CREATE INDEX idx_refresh_tokens_expires_at ON refresh_tokens(expires_at);

-- =============================================================================
-- TABLE: brokers
-- =============================================================================

CREATE TABLE brokers (
    id                      UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    code                    VARCHAR(20) NOT NULL UNIQUE,
    name                    VARCHAR(255) NOT NULL,
    license_number          VARCHAR(100),
    regulator               VARCHAR(100),
    country                 VARCHAR(100),
    -- Risk limits
    max_gross_exposure      NUMERIC(20, 2) NOT NULL DEFAULT 0,
    max_net_exposure        NUMERIC(20, 2) NOT NULL DEFAULT 0,
    max_daily_loss          NUMERIC(20, 2) NOT NULL DEFAULT 0,
    max_leverage            NUMERIC(8, 2) NOT NULL DEFAULT 10,
    margin_call_threshold   NUMERIC(5, 4) NOT NULL DEFAULT 0.80,  -- 80%
    -- Status
    is_active               BOOLEAN NOT NULL DEFAULT true,
    suspended_at            TIMESTAMPTZ,
    suspension_reason       TEXT,
    -- Metadata
    contact_email           VARCHAR(255),
    contact_phone           VARCHAR(50),
    notes                   TEXT,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_brokers_code ON brokers(code);
CREATE INDEX idx_brokers_is_active ON brokers(is_active);

-- =============================================================================
-- TABLE: traders
-- =============================================================================

CREATE TABLE traders (
    id                      UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    broker_id               UUID NOT NULL REFERENCES brokers(id),
    trader_code             VARCHAR(50) NOT NULL UNIQUE,
    full_name               VARCHAR(255) NOT NULL,
    email                   VARCHAR(255),
    -- Risk parameters
    max_position_size       NUMERIC(20, 2) NOT NULL DEFAULT 0,
    max_daily_loss          NUMERIC(20, 2) NOT NULL DEFAULT 0,
    max_leverage            NUMERIC(8, 2) NOT NULL DEFAULT 5,
    allowed_instruments     TEXT[],  -- NULL means all
    -- Risk state
    current_pnl             NUMERIC(20, 2) NOT NULL DEFAULT 0,
    daily_pnl               NUMERIC(20, 2) NOT NULL DEFAULT 0,
    gross_exposure          NUMERIC(20, 2) NOT NULL DEFAULT 0,
    net_exposure            NUMERIC(20, 2) NOT NULL DEFAULT 0,
    margin_used             NUMERIC(20, 2) NOT NULL DEFAULT 0,
    margin_available        NUMERIC(20, 2) NOT NULL DEFAULT 0,
    risk_score              NUMERIC(5, 2) NOT NULL DEFAULT 0,  -- 0-100
    -- Status
    is_active               BOOLEAN NOT NULL DEFAULT true,
    is_suspended            BOOLEAN NOT NULL DEFAULT false,
    suspended_at            TIMESTAMPTZ,
    suspension_reason       TEXT,
    -- Metadata
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_traders_broker_id ON traders(broker_id);
CREATE INDEX idx_traders_trader_code ON traders(trader_code);
CREATE INDEX idx_traders_is_active ON traders(is_active);
CREATE INDEX idx_traders_risk_score ON traders(risk_score DESC);
CREATE INDEX idx_traders_daily_pnl ON traders(daily_pnl);

-- =============================================================================
-- TABLE: trades (partitioned by month)
-- =============================================================================

CREATE TABLE trades (
    id              UUID NOT NULL DEFAULT uuid_generate_v4(),
    broker_id       UUID NOT NULL REFERENCES brokers(id),
    trader_id       UUID NOT NULL REFERENCES traders(id),
    instrument      VARCHAR(50) NOT NULL,
    exchange        VARCHAR(20) NOT NULL,
    side            trade_side NOT NULL,
    quantity        NUMERIC(20, 6) NOT NULL,
    price           NUMERIC(20, 6) NOT NULL,
    notional_value  NUMERIC(20, 2) GENERATED ALWAYS AS (quantity * price) STORED,
    status          trade_status NOT NULL DEFAULT 'pending',
    order_id        VARCHAR(100),
    execution_id    VARCHAR(100),
    venue_order_id  VARCHAR(100),
    -- Latency tracking
    order_placed_at     TIMESTAMPTZ NOT NULL,
    order_executed_at   TIMESTAMPTZ,
    execution_latency_ms INTEGER,
    -- Flags
    is_flagged          BOOLEAN NOT NULL DEFAULT false,
    flag_reason         TEXT,
    -- Metadata
    client_ip           INET,
    session_id          UUID,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id, created_at)
) PARTITION BY RANGE (created_at);

-- Monthly partitions (create via script for production)
CREATE TABLE trades_2025_01 PARTITION OF trades
    FOR VALUES FROM ('2025-01-01') TO ('2025-02-01');
CREATE TABLE trades_2025_q2 PARTITION OF trades
    FOR VALUES FROM ('2025-04-01') TO ('2025-07-01');
CREATE TABLE trades_2025_q3 PARTITION OF trades
    FOR VALUES FROM ('2025-07-01') TO ('2025-10-01');
CREATE TABLE trades_2025_q4 PARTITION OF trades
    FOR VALUES FROM ('2025-10-01') TO ('2026-01-01');
CREATE TABLE trades_2026_q1 PARTITION OF trades
    FOR VALUES FROM ('2026-01-01') TO ('2026-04-01');
CREATE TABLE trades_2026_q2 PARTITION OF trades
    FOR VALUES FROM ('2026-04-01') TO ('2026-07-01');

CREATE INDEX idx_trades_trader_id ON trades(trader_id, created_at DESC);
CREATE INDEX idx_trades_broker_id ON trades(broker_id, created_at DESC);
CREATE INDEX idx_trades_instrument ON trades(instrument, created_at DESC);
CREATE INDEX idx_trades_status ON trades(status);
CREATE INDEX idx_trades_is_flagged ON trades(is_flagged) WHERE is_flagged = true;
CREATE INDEX idx_trades_order_placed_at ON trades(order_placed_at DESC);

-- =============================================================================
-- TABLE: positions
-- =============================================================================

CREATE TABLE positions (
    id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    broker_id           UUID NOT NULL REFERENCES brokers(id),
    trader_id           UUID NOT NULL REFERENCES traders(id),
    instrument          VARCHAR(50) NOT NULL,
    exchange            VARCHAR(20) NOT NULL,
    side                trade_side NOT NULL,
    quantity            NUMERIC(20, 6) NOT NULL,
    avg_entry_price     NUMERIC(20, 6) NOT NULL,
    current_price       NUMERIC(20, 6),
    notional_value      NUMERIC(20, 2),
    unrealized_pnl      NUMERIC(20, 2) NOT NULL DEFAULT 0,
    realized_pnl        NUMERIC(20, 2) NOT NULL DEFAULT 0,
    margin_required     NUMERIC(20, 2) NOT NULL DEFAULT 0,
    leverage            NUMERIC(8, 2) NOT NULL DEFAULT 1,
    status              position_status NOT NULL DEFAULT 'open',
    opened_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    closed_at           TIMESTAMPTZ,
    close_price         NUMERIC(20, 6),
    liquidation_price   NUMERIC(20, 6),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_positions_trader_id ON positions(trader_id);
CREATE INDEX idx_positions_broker_id ON positions(broker_id);
CREATE INDEX idx_positions_instrument ON positions(instrument);
CREATE INDEX idx_positions_status ON positions(status);
CREATE INDEX idx_positions_open ON positions(trader_id, status) WHERE status = 'open';

-- =============================================================================
-- TABLE: alerts
-- =============================================================================

CREATE TABLE alerts (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    severity        alert_severity NOT NULL,
    status          alert_status NOT NULL DEFAULT 'open',
    category        VARCHAR(100) NOT NULL,  -- e.g. 'RISK_LIMIT', 'SURVEILLANCE', 'INFRA'
    title           VARCHAR(500) NOT NULL,
    description     TEXT NOT NULL,
    -- Entity references (nullable, alert may not be tied to a single entity)
    broker_id       UUID REFERENCES brokers(id),
    trader_id       UUID REFERENCES traders(id),
    trade_id        UUID,
    -- Integrity
    payload_json    JSONB NOT NULL DEFAULT '{}',
    signature       VARCHAR(128) NOT NULL,   -- HMAC-SHA256 of alert content
    -- Lifecycle
    triggered_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    acknowledged_at TIMESTAMPTZ,
    acknowledged_by UUID REFERENCES users(id),
    resolved_at     TIMESTAMPTZ,
    resolved_by     UUID REFERENCES users(id),
    escalated_at    TIMESTAMPTZ,
    escalated_to    UUID REFERENCES users(id),
    -- Metadata
    source_service  VARCHAR(100) NOT NULL,
    rule_id         VARCHAR(100),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_alerts_severity ON alerts(severity);
CREATE INDEX idx_alerts_status ON alerts(status);
CREATE INDEX idx_alerts_broker_id ON alerts(broker_id);
CREATE INDEX idx_alerts_trader_id ON alerts(trader_id);
CREATE INDEX idx_alerts_triggered_at ON alerts(triggered_at DESC);
CREATE INDEX idx_alerts_open ON alerts(status, severity) WHERE status = 'open';

-- =============================================================================
-- TABLE: audit_logs (hash-chained, append-only, partitioned)
-- =============================================================================

CREATE TABLE audit_logs (
    id              BIGSERIAL,
    sequence_num    BIGINT NOT NULL,     -- monotonically increasing
    timestamp       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    actor_id        UUID,               -- NULL for system events
    actor_email     VARCHAR(255),
    actor_role      user_role,
    action          audit_action NOT NULL,
    entity_type     VARCHAR(100),
    entity_id       UUID,
    -- Payload (AES-256-GCM encrypted for sensitive fields)
    payload_json    JSONB NOT NULL DEFAULT '{}',
    ip_address      INET,
    session_id      UUID,
    -- Hash chain
    prev_hash       VARCHAR(64) NOT NULL,  -- SHA-256 hex of previous entry
    current_hash    VARCHAR(64) NOT NULL,  -- SHA-256 hex of this entry
    signature       VARCHAR(128) NOT NULL, -- HMAC-SHA256(current_hash, server_secret)
    -- Partition key
    log_date        DATE NOT NULL DEFAULT CURRENT_DATE,
    PRIMARY KEY (id, log_date)
) PARTITION BY RANGE (log_date);

-- Quarterly partitions
CREATE TABLE audit_logs_2025_q1 PARTITION OF audit_logs
    FOR VALUES FROM ('2025-01-01') TO ('2025-04-01');
CREATE TABLE audit_logs_2025_q2 PARTITION OF audit_logs
    FOR VALUES FROM ('2025-04-01') TO ('2025-07-01');
CREATE TABLE audit_logs_2025_q3 PARTITION OF audit_logs
    FOR VALUES FROM ('2025-07-01') TO ('2025-10-01');
CREATE TABLE audit_logs_2025_q4 PARTITION OF audit_logs
    FOR VALUES FROM ('2025-10-01') TO ('2026-01-01');
CREATE TABLE audit_logs_2026_q1 PARTITION OF audit_logs
    FOR VALUES FROM ('2026-01-01') TO ('2026-04-01');
CREATE TABLE audit_logs_2026_q2 PARTITION OF audit_logs
    FOR VALUES FROM ('2026-04-01') TO ('2026-07-01');

CREATE UNIQUE INDEX idx_audit_logs_sequence ON audit_logs(sequence_num);
CREATE INDEX idx_audit_logs_actor_id ON audit_logs(actor_id);
CREATE INDEX idx_audit_logs_action ON audit_logs(action);
CREATE INDEX idx_audit_logs_entity ON audit_logs(entity_type, entity_id);
CREATE INDEX idx_audit_logs_timestamp ON audit_logs(timestamp DESC);
CREATE INDEX idx_audit_logs_current_hash ON audit_logs(current_hash);

-- Prevent updates and deletes on audit_logs (enforce append-only)
CREATE OR REPLACE FUNCTION prevent_audit_log_modification()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'audit_logs table is append-only. Modifications and deletions are not permitted.';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER audit_logs_no_update
    BEFORE UPDATE ON audit_logs
    FOR EACH ROW EXECUTE FUNCTION prevent_audit_log_modification();

CREATE TRIGGER audit_logs_no_delete
    BEFORE DELETE ON audit_logs
    FOR EACH ROW EXECUTE FUNCTION prevent_audit_log_modification();

-- =============================================================================
-- TABLE: infrastructure_metrics (time-series, partitioned by day)
-- =============================================================================

CREATE TABLE infrastructure_metrics (
    id              UUID NOT NULL DEFAULT uuid_generate_v4(),
    component       infra_component NOT NULL,
    component_id    VARCHAR(100),    -- specific instance ID (e.g. pod name)
    status          health_status NOT NULL,
    -- Metrics
    cpu_percent         NUMERIC(5, 2),
    memory_percent      NUMERIC(5, 2),
    disk_percent        NUMERIC(5, 2),
    latency_ms          NUMERIC(10, 3),
    error_rate          NUMERIC(8, 6),    -- errors per second
    requests_per_sec    NUMERIC(12, 3),
    kafka_lag           BIGINT,
    connections_active  INTEGER,
    connections_max     INTEGER,
    -- Custom metrics as JSON
    custom_metrics      JSONB,
    -- Timestamps
    collected_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    metric_date         DATE NOT NULL DEFAULT CURRENT_DATE,
    PRIMARY KEY (id, metric_date)
) PARTITION BY RANGE (metric_date);

CREATE TABLE infra_metrics_2025_q1 PARTITION OF infrastructure_metrics
    FOR VALUES FROM ('2025-01-01') TO ('2025-04-01');
CREATE TABLE infra_metrics_2025_q2 PARTITION OF infrastructure_metrics
    FOR VALUES FROM ('2025-04-01') TO ('2025-07-01');
CREATE TABLE infra_metrics_2025_q3 PARTITION OF infrastructure_metrics
    FOR VALUES FROM ('2025-07-01') TO ('2025-10-01');
CREATE TABLE infra_metrics_2025_q4 PARTITION OF infrastructure_metrics
    FOR VALUES FROM ('2025-10-01') TO ('2026-01-01');
CREATE TABLE infra_metrics_2026_q1 PARTITION OF infrastructure_metrics
    FOR VALUES FROM ('2026-01-01') TO ('2026-04-01');
CREATE TABLE infra_metrics_2026_q2 PARTITION OF infrastructure_metrics
    FOR VALUES FROM ('2026-04-01') TO ('2026-07-01');

CREATE INDEX idx_infra_metrics_component ON infrastructure_metrics(component, collected_at DESC);
CREATE INDEX idx_infra_metrics_status ON infrastructure_metrics(status);
CREATE INDEX idx_infra_metrics_collected_at ON infrastructure_metrics(collected_at DESC);

-- =============================================================================
-- TABLE: suspicious_activities
-- =============================================================================

CREATE TABLE suspicious_activities (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    broker_id       UUID NOT NULL REFERENCES brokers(id),
    trader_id       UUID NOT NULL REFERENCES traders(id),
    pattern         suspicious_pattern NOT NULL,
    severity        alert_severity NOT NULL,
    -- Detection details
    confidence_score    NUMERIC(5, 4) NOT NULL,  -- 0.0000 to 1.0000
    anomaly_score       NUMERIC(8, 4),
    detection_method    VARCHAR(100) NOT NULL,    -- 'rule_engine', 'statistical', 'ml'
    rule_id             VARCHAR(100),
    -- Evidence
    evidence_json       JSONB NOT NULL DEFAULT '{}',
    trade_ids           UUID[],
    time_window_start   TIMESTAMPTZ NOT NULL,
    time_window_end     TIMESTAMPTZ NOT NULL,
    instruments         VARCHAR(50)[],
    -- Status
    is_false_positive   BOOLEAN NOT NULL DEFAULT false,
    reviewed_by         UUID REFERENCES users(id),
    reviewed_at         TIMESTAMPTZ,
    review_notes        TEXT,
    alert_id            UUID REFERENCES alerts(id),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_suspicious_trader_id ON suspicious_activities(trader_id, created_at DESC);
CREATE INDEX idx_suspicious_broker_id ON suspicious_activities(broker_id, created_at DESC);
CREATE INDEX idx_suspicious_pattern ON suspicious_activities(pattern);
CREATE INDEX idx_suspicious_severity ON suspicious_activities(severity);
CREATE INDEX idx_suspicious_confidence ON suspicious_activities(confidence_score DESC);
CREATE INDEX idx_suspicious_unreviewed ON suspicious_activities(reviewed_at) WHERE reviewed_at IS NULL;

-- =============================================================================
-- INITIAL SEED: Genesis audit log entry (chain anchor)
-- =============================================================================

INSERT INTO audit_logs (
    sequence_num, timestamp, actor_id, actor_email, actor_role,
    action, entity_type, entity_id, payload_json, ip_address,
    session_id, prev_hash, current_hash, signature, log_date
) VALUES (
    0,
    '2025-01-01 00:00:00+00',
    NULL,
    'system',
    NULL,
    'SYSTEM_CONFIG_CHANGED',
    'system',
    NULL,
    '{"event": "genesis", "description": "Audit chain initialized"}',
    '127.0.0.1',
    NULL,
    '0000000000000000000000000000000000000000000000000000000000000000',
    encode(digest('genesis:risk-surveillance-system:v1.0.0', 'sha256'), 'hex'),
    'genesis-signature-placeholder',
    '2025-01-01'
);

-- =============================================================================
-- VIEWS
-- =============================================================================

-- Active open alerts summary
CREATE VIEW v_active_alerts AS
SELECT
    a.id, a.severity, a.status, a.category, a.title,
    a.triggered_at,
    b.code AS broker_code, b.name AS broker_name,
    t.trader_code, t.full_name AS trader_name,
    a.source_service
FROM alerts a
LEFT JOIN brokers b ON a.broker_id = b.id
LEFT JOIN traders t ON a.trader_id = t.id
WHERE a.status IN ('open', 'escalated')
ORDER BY
    CASE a.severity WHEN 'critical' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END,
    a.triggered_at DESC;

-- Trader risk summary
CREATE VIEW v_trader_risk_summary AS
SELECT
    t.id, t.trader_code, t.full_name,
    b.code AS broker_code, b.name AS broker_name,
    t.daily_pnl, t.gross_exposure, t.net_exposure,
    t.margin_used, t.margin_available,
    t.risk_score,
    CASE
        WHEN t.risk_score >= 80 THEN 'critical'
        WHEN t.risk_score >= 60 THEN 'high'
        WHEN t.risk_score >= 40 THEN 'medium'
        ELSE 'low'
    END AS risk_level,
    COALESCE(
        (SELECT COUNT(*) FROM suspicious_activities sa
         WHERE sa.trader_id = t.id
         AND sa.created_at > NOW() - INTERVAL '24 hours'),
        0
    ) AS suspicious_activity_count_24h,
    t.is_active, t.is_suspended
FROM traders t
JOIN brokers b ON t.broker_id = b.id;

-- =============================================================================
-- FUNCTIONS
-- =============================================================================

-- Auto-update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_brokers_updated_at BEFORE UPDATE ON brokers
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_traders_updated_at BEFORE UPDATE ON traders
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_positions_updated_at BEFORE UPDATE ON positions
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_suspicious_updated_at BEFORE UPDATE ON suspicious_activities
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
