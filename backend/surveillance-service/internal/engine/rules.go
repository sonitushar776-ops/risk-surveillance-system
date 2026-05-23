// Package engine implements trade surveillance detection rules.
// Each rule is independently testable and implements the Rule interface.
// The RuleEngine runs all applicable rules against incoming trade events.
package engine

import (
	"context"
	"fmt"
	"math"
	"time"

	"github.com/google/uuid"

	"github.com/rss/shared/pkg/types"
)

// Rule is the interface all surveillance detection rules must implement.
type Rule interface {
	// ID returns the unique identifier for this rule (e.g., "WASH_TRADING_001")
	ID() string
	// Name returns a human-readable name for the rule
	Name() string
	// Evaluate runs the rule against recent trade activity.
	// Returns a detection if the rule fires, nil otherwise.
	Evaluate(ctx context.Context, input RuleInput) (*Detection, error)
}

// RuleInput provides all context a rule needs to evaluate trading activity.
type RuleInput struct {
	Trade         types.Trade
	RecentTrades  []types.Trade  // recent trades by the same trader
	AllPositions  []types.Position
	TraderHistory TraderHistory
}

// TraderHistory aggregates historical statistics for anomaly comparison.
type TraderHistory struct {
	TraderID          uuid.UUID
	AvgDailyVolume    float64
	StdDevDailyVolume float64
	AvgTradeSize      float64
	StdDevTradeSize   float64
	TypicalInstruments []string
}

// Detection represents a rule firing with evidence.
type Detection struct {
	RuleID          string
	Pattern         types.SuspiciousPattern
	Severity        types.AlertSeverity
	ConfidenceScore float64 // 0.0 - 1.0
	AnomalyScore    float64 // Z-score or similar
	Title           string
	Description     string
	Evidence        map[string]interface{}
	TradeIDs        []uuid.UUID
	InstrumentScope []string
	TimeWindow      [2]time.Time
}

// =============================================================================
// Rule: Wash Trading Detection
// Wash trading: buying and selling the same instrument to inflate volume
// with no economic purpose. Key signals: same instrument, opposite sides,
// similar quantities, short time window.
// =============================================================================

// WashTradingRule detects circular buy/sell patterns on the same instrument.
type WashTradingRule struct{}

func (r *WashTradingRule) ID() string   { return "WASH_TRADING_001" }
func (r *WashTradingRule) Name() string { return "Wash Trading Detector" }

func (r *WashTradingRule) Evaluate(ctx context.Context, input RuleInput) (*Detection, error) {
	current := input.Trade
	window := 30 * time.Minute
	minMatchRatio := 0.95 // quantities must match within 5%

	var matchingTrades []types.Trade
	for _, t := range input.RecentTrades {
		if t.ID == current.ID {
			continue
		}
		if t.Instrument != current.Instrument {
			continue
		}
		// Opposite side
		oppositeSide := types.TradeSideSell
		if current.Side == types.TradeSideSell {
			oppositeSide = types.TradeSideBuy
		}
		if t.Side != oppositeSide {
			continue
		}
		// Within time window
		timeDiff := current.OrderPlacedAt.Sub(t.OrderPlacedAt)
		if timeDiff < 0 {
			timeDiff = -timeDiff
		}
		if timeDiff > window {
			continue
		}
		// Similar quantity
		ratio := math.Min(current.Quantity, t.Quantity) / math.Max(current.Quantity, t.Quantity)
		if ratio >= minMatchRatio {
			matchingTrades = append(matchingTrades, t)
		}
	}

	if len(matchingTrades) == 0 {
		return nil, nil
	}

	tradeIDs := []uuid.UUID{current.ID}
	for _, t := range matchingTrades {
		tradeIDs = append(tradeIDs, t.ID)
	}

	// Higher confidence with more matching pairs
	confidence := math.Min(0.5+float64(len(matchingTrades))*0.2, 0.95)

	return &Detection{
		RuleID:          r.ID(),
		Pattern:         types.PatternWashTrading,
		Severity:        types.SeverityMedium,
		ConfidenceScore: confidence,
		Title:           fmt.Sprintf("Wash Trading Detected: %s (%d matching pairs)", current.Instrument, len(matchingTrades)),
		Description: fmt.Sprintf(
			"Trader executed %d offsetting buy/sell trades on %s within a %s window with >%.0f%% quantity match",
			len(matchingTrades), current.Instrument, window, minMatchRatio*100,
		),
		Evidence: map[string]interface{}{
			"instrument":       current.Instrument,
			"matching_trades":  len(matchingTrades),
			"time_window_min":  window.Minutes(),
			"quantity_match_threshold": minMatchRatio,
		},
		TradeIDs:        tradeIDs,
		InstrumentScope: []string{current.Instrument},
		TimeWindow:      [2]time.Time{matchingTrades[len(matchingTrades)-1].OrderPlacedAt, current.OrderPlacedAt},
	}, nil
}

// =============================================================================
// Rule: Abnormal Volume Detection
// Uses Z-score to detect if current trade volume deviates significantly
// from the trader's historical average. Z > 3 is flagged.
// =============================================================================

// AbnormalVolumeRule flags trades that are statistically anomalous in size.
type AbnormalVolumeRule struct{}

func (r *AbnormalVolumeRule) ID() string   { return "ABNORMAL_VOLUME_001" }
func (r *AbnormalVolumeRule) Name() string { return "Abnormal Volume Detector" }

func (r *AbnormalVolumeRule) Evaluate(ctx context.Context, input RuleInput) (*Detection, error) {
	if input.TraderHistory.StdDevTradeSize == 0 {
		return nil, nil // not enough history
	}

	zScore := (input.Trade.NotionalValue - input.TraderHistory.AvgTradeSize) / input.TraderHistory.StdDevTradeSize

	if zScore < 3.0 {
		return nil, nil // within normal range
	}

	severity := types.SeverityLow
	confidence := 0.6
	if zScore >= 5.0 {
		severity = types.SeverityCritical
		confidence = 0.85
	} else if zScore >= 4.0 {
		severity = types.SeverityMedium
		confidence = 0.72
	}

	return &Detection{
		RuleID:          r.ID(),
		Pattern:         types.PatternAbnormalVolume,
		Severity:        severity,
		ConfidenceScore: confidence,
		AnomalyScore:    zScore,
		Title:           fmt.Sprintf("Abnormal Volume: %s (Z=%.2f)", input.Trade.Instrument, zScore),
		Description: fmt.Sprintf(
			"Trade notional value %.2f is %.1f standard deviations above trader's historical average of %.2f",
			input.Trade.NotionalValue, zScore, input.TraderHistory.AvgTradeSize,
		),
		Evidence: map[string]interface{}{
			"trade_notional":   input.Trade.NotionalValue,
			"historical_avg":   input.TraderHistory.AvgTradeSize,
			"historical_stddev": input.TraderHistory.StdDevTradeSize,
			"z_score":          zScore,
		},
		TradeIDs:        []uuid.UUID{input.Trade.ID},
		InstrumentScope: []string{input.Trade.Instrument},
		TimeWindow:      [2]time.Time{input.Trade.OrderPlacedAt, input.Trade.OrderPlacedAt},
	}, nil
}

// =============================================================================
// Rule: Spoofing Detection
// Spoofing: placing large orders then cancelling them to manipulate price.
// Signal: high cancel/fill ratio in short timeframe on same instrument.
// =============================================================================

// SpoofingRule detects high order cancellation rates suggesting price manipulation.
type SpoofingRule struct{}

func (r *SpoofingRule) ID() string   { return "SPOOFING_001" }
func (r *SpoofingRule) Name() string { return "Spoofing / Order Cancellation Detector" }

func (r *SpoofingRule) Evaluate(ctx context.Context, input RuleInput) (*Detection, error) {
	window := 5 * time.Minute
	minCancelledCount := 3
	cancelRatioThreshold := 0.70 // 70% of orders cancelled

	var cancelled, total int
	var cancelledTradeIDs []uuid.UUID

	for _, t := range input.RecentTrades {
		if t.Instrument != input.Trade.Instrument {
			continue
		}
		timeDiff := input.Trade.OrderPlacedAt.Sub(t.OrderPlacedAt)
		if timeDiff < 0 || timeDiff > window {
			continue
		}
		total++
		if t.Status == types.TradeStatusCancelled {
			cancelled++
			cancelledTradeIDs = append(cancelledTradeIDs, t.ID)
		}
	}

	if total == 0 || cancelled < minCancelledCount {
		return nil, nil
	}

	cancelRatio := float64(cancelled) / float64(total)
	if cancelRatio < cancelRatioThreshold {
		return nil, nil
	}

	confidence := math.Min(0.50+cancelRatio*0.40, 0.92)

	return &Detection{
		RuleID:          r.ID(),
		Pattern:         types.PatternSpoofing,
		Severity:        types.SeverityMedium,
		ConfidenceScore: confidence,
		AnomalyScore:    cancelRatio * 100,
		Title:           fmt.Sprintf("Potential Spoofing: %s (%.0f%% cancel rate)", input.Trade.Instrument, cancelRatio*100),
		Description: fmt.Sprintf(
			"%d of %d orders on %s cancelled within %s — %.0f%% cancellation rate exceeds threshold",
			cancelled, total, input.Trade.Instrument, window, cancelRatio*100,
		),
		Evidence: map[string]interface{}{
			"cancelled_orders": cancelled,
			"total_orders":     total,
			"cancel_ratio":     cancelRatio,
			"time_window_min":  window.Minutes(),
		},
		TradeIDs:        append(cancelledTradeIDs, input.Trade.ID),
		InstrumentScope: []string{input.Trade.Instrument},
		TimeWindow:      [2]time.Time{input.Trade.OrderPlacedAt.Add(-window), input.Trade.OrderPlacedAt},
	}, nil
}

// =============================================================================
// Rule: Pump & Dump Detection
// Signal: burst of aggressive buy orders followed by large price increase,
// then rapid sell-off. Statistical approach using price deviation.
// =============================================================================

// PumpAndDumpRule detects coordinated buy-then-sell manipulation patterns.
type PumpAndDumpRule struct{}

func (r *PumpAndDumpRule) ID() string   { return "PUMP_DUMP_001" }
func (r *PumpAndDumpRule) Name() string { return "Pump & Dump Pattern Detector" }

func (r *PumpAndDumpRule) Evaluate(ctx context.Context, input RuleInput) (*Detection, error) {
	buyWindow := 15 * time.Minute
	pumpThresholdPct := 5.0 // 5% price increase

	var buyTrades, sellTrades []types.Trade
	basePrice := input.Trade.Price

	for _, t := range input.RecentTrades {
		if t.Instrument != input.Trade.Instrument {
			continue
		}
		timeDiff := input.Trade.OrderPlacedAt.Sub(t.OrderPlacedAt)
		if timeDiff < 0 || timeDiff > buyWindow {
			continue
		}
		if t.Side == types.TradeSideBuy {
			buyTrades = append(buyTrades, t)
			if t.Price < basePrice {
				basePrice = t.Price // find lowest price in window
			}
		} else {
			sellTrades = append(sellTrades, t)
		}
	}

	if len(buyTrades) < 3 || len(sellTrades) < 2 {
		return nil, nil
	}

	// Check if current trade is a large sell after price pump
	if input.Trade.Side != types.TradeSideSell {
		return nil, nil
	}

	priceChangePct := ((input.Trade.Price - basePrice) / basePrice) * 100
	if priceChangePct < pumpThresholdPct {
		return nil, nil
	}

	confidence := math.Min(0.40+priceChangePct*0.03, 0.80)

	tradeIDs := []uuid.UUID{input.Trade.ID}
	for _, t := range buyTrades {
		tradeIDs = append(tradeIDs, t.ID)
	}

	return &Detection{
		RuleID:          r.ID(),
		Pattern:         types.PatternPumpAndDump,
		Severity:        types.SeverityCritical,
		ConfidenceScore: confidence,
		AnomalyScore:    priceChangePct,
		Title:           fmt.Sprintf("Pump & Dump: %s (+%.1f%% price move)", input.Trade.Instrument, priceChangePct),
		Description: fmt.Sprintf(
			"Pattern: %d buy trades drove %s price up %.1f%% from %.2f to %.2f, followed by %d sell trades",
			len(buyTrades), input.Trade.Instrument, priceChangePct, basePrice, input.Trade.Price, len(sellTrades),
		),
		Evidence: map[string]interface{}{
			"buy_trade_count":  len(buyTrades),
			"sell_trade_count": len(sellTrades),
			"base_price":       basePrice,
			"current_price":    input.Trade.Price,
			"price_change_pct": priceChangePct,
		},
		TradeIDs:        tradeIDs,
		InstrumentScope: []string{input.Trade.Instrument},
		TimeWindow:      [2]time.Time{input.Trade.OrderPlacedAt.Add(-buyWindow), input.Trade.OrderPlacedAt},
	}, nil
}

// =============================================================================
// RuleEngine runs all rules against incoming trade events
// =============================================================================

// RuleEngine holds all registered detection rules.
type RuleEngine struct {
	rules []Rule
}

// NewRuleEngine creates a RuleEngine with all built-in rules registered.
func NewRuleEngine() *RuleEngine {
	return &RuleEngine{
		rules: []Rule{
			&WashTradingRule{},
			&AbnormalVolumeRule{},
			&SpoofingRule{},
			&PumpAndDumpRule{},
		},
	}
}

// EvaluateAll runs all rules against the provided input.
// Returns all detections that fired (may be multiple per trade event).
func (e *RuleEngine) EvaluateAll(ctx context.Context, input RuleInput) ([]Detection, error) {
	var detections []Detection

	for _, rule := range e.rules {
		detection, err := rule.Evaluate(ctx, input)
		if err != nil {
			// Log but don't fail — one rule error shouldn't block others
			continue
		}
		if detection != nil {
			detections = append(detections, *detection)
		}
	}

	return detections, nil
}
