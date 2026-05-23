// Package service implements the core risk calculation engine.
// It computes real-time risk scores for traders based on their
// positions, P&L, exposure, and leverage — and publishes score
// updates via Kafka when breach thresholds are crossed.
package service

import (
	"context"
	"fmt"
	"log/slog"
	"math"
	"time"

	"github.com/google/uuid"

	"github.com/rss/risk-engine-service/internal/repository"
	sharedKafka "github.com/rss/shared/pkg/kafka"
	"github.com/rss/shared/pkg/types"
)

// RiskWeights defines the contribution of each factor to the composite risk score.
// All weights must sum to 1.0.
var RiskWeights = struct {
	MarginUtilization float64
	DailyPnLVsLimit   float64
	LeverageRatio     float64
	ExposureVsLimit   float64
	OpenPositionCount float64
}{
	MarginUtilization: 0.30, // 30% weight
	DailyPnLVsLimit:   0.25, // 25% weight
	LeverageRatio:     0.20, // 20% weight
	ExposureVsLimit:   0.20, // 20% weight
	OpenPositionCount: 0.05, // 5% weight
}

// RiskEngineService calculates real-time risk scores for traders.
type RiskEngineService struct {
	traderRepo   *repository.TraderRepository
	positionRepo *repository.PositionRepository
	brokerRepo   *repository.BrokerRepository
	producer     *sharedKafka.Producer
	logger       *slog.Logger
}

// NewRiskEngineService creates a new RiskEngineService.
func NewRiskEngineService(
	traderRepo *repository.TraderRepository,
	positionRepo *repository.PositionRepository,
	brokerRepo *repository.BrokerRepository,
	producer *sharedKafka.Producer,
	logger *slog.Logger,
) *RiskEngineService {
	return &RiskEngineService{
		traderRepo:   traderRepo,
		positionRepo: positionRepo,
		brokerRepo:   brokerRepo,
		producer:     producer,
		logger:       logger,
	}
}

// RiskFactors holds the individual components that feed into the composite score.
type RiskFactors struct {
	MarginUtilizationPct float64 // margin_used / margin_total * 100
	DailyPnLUtilPct      float64 // |daily_pnl| / max_daily_loss * 100 (only if loss)
	LeverageUtilPct      float64 // current_leverage / max_leverage * 100
	ExposureUtilPct      float64 // gross_exposure / max_gross_exposure * 100
	OpenPositionScore    float64 // normalized position count score
	CompositeScore       float64 // weighted composite 0-100
	RiskLevel            string  // low/medium/high/critical
}

// RecalculateTraderRisk computes and persists the updated risk score for a trader.
// Called whenever a trade is executed or a position changes.
func (s *RiskEngineService) RecalculateTraderRisk(ctx context.Context, traderID uuid.UUID, trigger string) (*types.RiskScoreUpdatedEvent, error) {
	// Fetch trader
	trader, err := s.traderRepo.GetByID(ctx, traderID)
	if err != nil {
		return nil, fmt.Errorf("fetch trader %s: %w", traderID, err)
	}

	// Fetch broker limits
	broker, err := s.brokerRepo.GetByID(ctx, trader.BrokerID)
	if err != nil {
		return nil, fmt.Errorf("fetch broker: %w", err)
	}

	// Fetch open positions
	positions, err := s.positionRepo.GetOpenByTrader(ctx, traderID)
	if err != nil {
		return nil, fmt.Errorf("fetch positions: %w", err)
	}

	// Recompute aggregated exposure from positions
	var totalGrossExposure, totalMarginRequired float64
	var maxLeverageUsed float64
	for _, p := range positions {
		totalGrossExposure += p.NotionalValue
		totalMarginRequired += p.MarginRequired
		if p.Leverage > maxLeverageUsed {
			maxLeverageUsed = p.Leverage
		}
	}

	// Apply effective limits (use broker-level if tighter)
	effectiveMaxLoss := minFloat(trader.MaxDailyLoss, broker.MaxDailyLoss)
	effectiveMaxExposure := minFloat(trader.MaxPositionSize*10, broker.MaxGrossExposure) // proxy
	effectiveMaxLeverage := minFloat(trader.MaxLeverage, broker.MaxLeverage)
	totalMargin := totalMarginRequired + trader.MarginAvailable

	// Compute risk factors
	factors := s.computeRiskFactors(RiskInputs{
		DailyPnL:             trader.DailyPnL,
		MaxDailyLoss:         effectiveMaxLoss,
		GrossExposure:        totalGrossExposure,
		MaxGrossExposure:     effectiveMaxExposure,
		MarginUsed:           totalMarginRequired,
		TotalMargin:          totalMargin,
		CurrentLeverage:      maxLeverageUsed,
		MaxLeverage:          effectiveMaxLeverage,
		OpenPositionCount:    len(positions),
	})

	previousScore := trader.RiskScore

	// Persist updated metrics
	if err := s.traderRepo.UpdateRiskMetrics(ctx, repository.RiskMetricsUpdate{
		TraderID:        traderID,
		GrossExposure:   totalGrossExposure,
		MarginUsed:      totalMarginRequired,
		MarginAvailable: totalMargin - totalMarginRequired,
		RiskScore:       factors.CompositeScore,
	}); err != nil {
		return nil, fmt.Errorf("update risk metrics: %w", err)
	}

	// Build Kafka event
	event := &types.RiskScoreUpdatedEvent{
		EventID:       uuid.New(),
		Timestamp:     time.Now(),
		TraderID:      traderID,
		BrokerID:      trader.BrokerID,
		PreviousScore: previousScore,
		NewScore:      factors.CompositeScore,
		Trigger:       trigger,
		GrossExposure: totalGrossExposure,
		NetExposure:   trader.NetExposure,
		MarginUsed:    totalMarginRequired,
		DailyPnL:      trader.DailyPnL,
	}

	// Publish risk score update
	if err := s.producer.Publish(ctx,
		types.KafkaTopics.RiskScoreUpdated,
		traderID.String(),
		event,
	); err != nil {
		s.logger.Error("failed to publish risk score event", "trader_id", traderID, "error", err)
	}

	// Check for breach conditions and generate alerts
	s.checkBreachConditions(ctx, trader, broker, factors, positions)

	s.logger.Info("risk recalculated",
		"trader_id", traderID,
		"previous_score", previousScore,
		"new_score", factors.CompositeScore,
		"risk_level", factors.RiskLevel,
		"trigger", trigger,
	)

	return event, nil
}

// RiskInputs holds the raw metrics needed for risk score computation.
type RiskInputs struct {
	DailyPnL          float64
	MaxDailyLoss      float64
	GrossExposure     float64
	MaxGrossExposure  float64
	MarginUsed        float64
	TotalMargin       float64
	CurrentLeverage   float64
	MaxLeverage       float64
	OpenPositionCount int
}

// computeRiskFactors calculates the weighted composite risk score from 0 to 100.
//
// Score interpretation:
//   0-25  → LOW:      minimal risk, within comfortable limits
//   26-50 → MEDIUM:   approaching limits, worth monitoring
//   51-75 → HIGH:     significant risk, active monitoring required
//   76-100 → CRITICAL: limits nearly or fully breached, action required
func (s *RiskEngineService) computeRiskFactors(inp RiskInputs) RiskFactors {
	var f RiskFactors

	// --- 1. Margin Utilization ---
	if inp.TotalMargin > 0 {
		f.MarginUtilizationPct = (inp.MarginUsed / inp.TotalMargin) * 100
	}

	// --- 2. Daily P&L vs Loss Limit (only penalize losses) ---
	if inp.MaxDailyLoss > 0 && inp.DailyPnL < 0 {
		f.DailyPnLUtilPct = (math.Abs(inp.DailyPnL) / inp.MaxDailyLoss) * 100
	}

	// --- 3. Leverage Utilization ---
	if inp.MaxLeverage > 0 {
		f.LeverageUtilPct = (inp.CurrentLeverage / inp.MaxLeverage) * 100
	}

	// --- 4. Exposure vs Limit ---
	if inp.MaxGrossExposure > 0 {
		f.ExposureUtilPct = (inp.GrossExposure / inp.MaxGrossExposure) * 100
	}

	// --- 5. Open Position Count (normalized: >20 = max score) ---
	f.OpenPositionScore = math.Min(float64(inp.OpenPositionCount)/20.0*100, 100)

	// Clamp all percentages to [0, 100]
	f.MarginUtilizationPct = clamp(f.MarginUtilizationPct, 0, 100)
	f.DailyPnLUtilPct = clamp(f.DailyPnLUtilPct, 0, 100)
	f.LeverageUtilPct = clamp(f.LeverageUtilPct, 0, 100)
	f.ExposureUtilPct = clamp(f.ExposureUtilPct, 0, 100)

	// Weighted composite
	f.CompositeScore =
		f.MarginUtilizationPct*RiskWeights.MarginUtilization +
		f.DailyPnLUtilPct*RiskWeights.DailyPnLVsLimit +
		f.LeverageUtilPct*RiskWeights.LeverageRatio +
		f.ExposureUtilPct*RiskWeights.ExposureVsLimit +
		f.OpenPositionScore*RiskWeights.OpenPositionCount

	f.CompositeScore = clamp(f.CompositeScore, 0, 100)

	// Determine risk level
	switch {
	case f.CompositeScore >= 76:
		f.RiskLevel = "critical"
	case f.CompositeScore >= 51:
		f.RiskLevel = "high"
	case f.CompositeScore >= 26:
		f.RiskLevel = "medium"
	default:
		f.RiskLevel = "low"
	}

	return f
}

// checkBreachConditions evaluates risk factors against thresholds and fires alerts.
func (s *RiskEngineService) checkBreachConditions(
	ctx context.Context,
	trader *types.Trader,
	broker *types.Broker,
	factors RiskFactors,
	positions []*types.Position,
) {
	// Margin call threshold (broker-configurable, default 80%)
	marginCallThreshold := broker.MarginCallThreshold
	if marginCallThreshold == 0 {
		marginCallThreshold = 0.80
	}

	marginUtilRatio := factors.MarginUtilizationPct / 100.0
	if marginUtilRatio >= marginCallThreshold {
		s.publishAlertEvent(ctx, types.AlertGeneratedEvent{
			EventID:   uuid.New(),
			Timestamp: time.Now(),
			Alert: types.Alert{
				ID:          uuid.New(),
				Severity:    types.SeverityCritical,
				Status:      types.AlertStatusOpen,
				Category:    "RISK_LIMIT",
				Title:       fmt.Sprintf("Margin Call: %s (%.1f%% utilization)", trader.TraderCode, factors.MarginUtilizationPct),
				Description: fmt.Sprintf("Trader %s has used %.1f%% of available margin, breaching the %.0f%% threshold. Immediate action required.", trader.FullName, factors.MarginUtilizationPct, marginCallThreshold*100),
				BrokerID:    &trader.BrokerID,
				TraderID:    &trader.ID,
				PayloadJSON: map[string]interface{}{
					"margin_utilization_pct": factors.MarginUtilizationPct,
					"threshold_pct":          marginCallThreshold * 100,
					"margin_used":            trader.MarginUsed,
					"margin_available":       trader.MarginAvailable,
				},
				TriggeredAt:   time.Now(),
				SourceService: "risk-engine-service",
				RuleID:        "MARGIN_CALL_THRESHOLD",
			},
		})
	}

	// Daily loss limit breach
	if trader.DailyPnL < 0 && trader.MaxDailyLoss > 0 {
		lossRatio := math.Abs(trader.DailyPnL) / trader.MaxDailyLoss
		if lossRatio >= 0.90 {
			severity := types.SeverityMedium
			if lossRatio >= 1.0 {
				severity = types.SeverityCritical
			}
			s.publishAlertEvent(ctx, types.AlertGeneratedEvent{
				EventID:   uuid.New(),
				Timestamp: time.Now(),
				Alert: types.Alert{
					Severity:    severity,
					Category:    "RISK_LIMIT",
					Title:       fmt.Sprintf("Daily Loss Limit: %s (%.1f%% of limit)", trader.TraderCode, lossRatio*100),
					Description: fmt.Sprintf("Trader %s daily P&L is %.2f against a limit of %.2f", trader.FullName, trader.DailyPnL, -trader.MaxDailyLoss),
					BrokerID:    &trader.BrokerID,
					TraderID:    &trader.ID,
					TriggeredAt: time.Now(),
					SourceService: "risk-engine-service",
					RuleID:        "DAILY_LOSS_LIMIT",
				},
			})
		}
	}
}

// publishAlertEvent publishes an alert to the alert.generated Kafka topic.
func (s *RiskEngineService) publishAlertEvent(ctx context.Context, event types.AlertGeneratedEvent) {
	key := event.Alert.SourceService
	if event.Alert.TraderID != nil {
		key = event.Alert.TraderID.String()
	}
	if err := s.producer.Publish(ctx, types.KafkaTopics.AlertGenerated, key, event); err != nil {
		s.logger.Error("failed to publish alert event", "error", err)
	}
}

// GetRiskSummary returns the current risk summary for a trader.
func (s *RiskEngineService) GetRiskSummary(ctx context.Context, traderID uuid.UUID) (*types.RiskSummary, error) {
	trader, err := s.traderRepo.GetByID(ctx, traderID)
	if err != nil {
		return nil, err
	}

	broker, err := s.brokerRepo.GetByID(ctx, trader.BrokerID)
	if err != nil {
		return nil, err
	}

	totalMargin := trader.MarginUsed + trader.MarginAvailable
	var marginUtilPct float64
	if totalMargin > 0 {
		marginUtilPct = (trader.MarginUsed / totalMargin) * 100
	}

	riskLevel := "low"
	switch {
	case trader.RiskScore >= 76:
		riskLevel = "critical"
	case trader.RiskScore >= 51:
		riskLevel = "high"
	case trader.RiskScore >= 26:
		riskLevel = "medium"
	}

	return &types.RiskSummary{
		TraderID:        trader.ID,
		TraderCode:      trader.TraderCode,
		FullName:        trader.FullName,
		BrokerCode:      broker.Code,
		RiskScore:       trader.RiskScore,
		RiskLevel:       riskLevel,
		DailyPnL:        trader.DailyPnL,
		GrossExposure:   trader.GrossExposure,
		NetExposure:     trader.NetExposure,
		MarginUsed:      trader.MarginUsed,
		MarginAvailable: trader.MarginAvailable,
		MarginUtilPct:   marginUtilPct,
	}, nil
}

// =============================================================================
// Helper functions
// =============================================================================

func clamp(v, min, max float64) float64 {
	if v < min {
		return min
	}
	if v > max {
		return max
	}
	return v
}

func minFloat(a, b float64) float64 {
	if a < b {
		return a
	}
	return b
}
