// Package service implements the audit logging service.
// All audit log writes go through this service which enforces the hash chain.
// Reads are provided for chain verification and log retrieval.
package service

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"time"

	"github.com/google/uuid"

	"github.com/rss/audit-service/internal/repository"
	sharedAudit "github.com/rss/shared/pkg/audit"
	"github.com/rss/shared/pkg/types"
)

// AuditService manages tamper-proof audit log creation and verification.
type AuditService struct {
	repo   *repository.AuditLogRepository
	hasher *sharedAudit.Hasher
	logger *slog.Logger
}

// NewAuditService creates a new AuditService.
func NewAuditService(repo *repository.AuditLogRepository, hasher *sharedAudit.Hasher, logger *slog.Logger) *AuditService {
	return &AuditService{
		repo:   repo,
		hasher: hasher,
		logger: logger,
	}
}

// AppendEntry creates a new audit log entry linked into the hash chain.
// This is the ONLY write path — all other services must go through here.
//
// The process:
//  1. Fetch the current chain tail (most recent entry's hash)
//  2. Serialize the payload
//  3. Compute the new entry's hash (incorporating prev_hash)
//  4. Compute the HMAC signature
//  5. Persist atomically
func (s *AuditService) AppendEntry(ctx context.Context, event types.AuditLogEntryEvent) (*types.AuditLog, error) {
	// Serialize payload to canonical JSON
	payloadJSON, err := json.Marshal(event.PayloadJSON)
	if err != nil {
		return nil, fmt.Errorf("marshal payload: %w", err)
	}

	// Fetch tail hash — must be done in a transaction with the insert
	// to prevent race conditions on sequence_num
	entry, err := s.repo.AppendWithChain(ctx, repository.AppendRequest{
		Timestamp:   time.Now().UTC(),
		ActorID:     event.ActorID,
		ActorEmail:  event.ActorEmail,
		ActorRole:   event.ActorRole,
		Action:      string(event.Action),
		EntityType:  event.EntityType,
		EntityID:    event.EntityID,
		PayloadJSON: string(payloadJSON),
		IPAddress:   event.IPAddress,
		Hasher:      s.hasher,
	})
	if err != nil {
		return nil, fmt.Errorf("append audit entry: %w", err)
	}

	s.logger.Info("audit entry written",
		"sequence_num", entry.SequenceNum,
		"action", entry.Action,
		"actor", entry.ActorEmail,
		"entity_type", entry.EntityType,
		"current_hash", entry.CurrentHash[:16]+"...", // log first 16 chars only
	)

	return entry, nil
}

// VerifyChain validates the audit chain integrity for a given time range.
// It loads all entries in the range and re-walks the hash chain.
//
// A failed verification means either:
//  - An entry was modified (tampered with)
//  - An entry was deleted (chain gap)
//  - The HMAC secret was changed (signature validation fails)
func (s *AuditService) VerifyChain(ctx context.Context, from, to time.Time) (*sharedAudit.VerificationResult, error) {
	entries, err := s.repo.GetByTimeRange(ctx, from, to)
	if err != nil {
		return nil, fmt.Errorf("fetch audit entries: %w", err)
	}

	s.logger.Info("verifying audit chain",
		"from", from,
		"to", to,
		"entries", len(entries),
	)

	// Convert to StoredEntry format for verification
	storedEntries := make([]sharedAudit.StoredEntry, len(entries))
	for i, e := range entries {
		var actorID *string
		if e.ActorID != nil {
			s := e.ActorID.String()
			actorID = &s
		}
		var entityID *string
		if e.EntityID != nil {
			s := e.EntityID.String()
			entityID = &s
		}

		storedEntries[i] = sharedAudit.StoredEntry{
			SequenceNum: e.SequenceNum,
			Timestamp:   e.Timestamp,
			ActorID:     actorID,
			ActorEmail:  e.ActorEmail,
			Action:      string(e.Action),
			EntityType:  e.EntityType,
			EntityID:    entityID,
			PayloadJSON: fmt.Sprintf("%v", e.PayloadJSON),
			IPAddress:   e.IPAddress,
			PrevHash:    e.PrevHash,
			CurrentHash: e.CurrentHash,
			Signature:   e.Signature,
		}
	}

	result := sharedAudit.VerifyChain(s.hasher, storedEntries)

	// Log the verification result itself as an audit entry
	action := types.AuditChainVerified
	if !result.Valid {
		action = types.AuditChainViolated
	}

	go s.AppendEntry(context.Background(), types.AuditLogEntryEvent{
		EventID:    uuid.New(),
		Timestamp:  time.Now(),
		ActorEmail: "system",
		Action:     action,
		EntityType: "audit_chain",
		PayloadJSON: map[string]interface{}{
			"from":            from,
			"to":              to,
			"entries_checked": result.EntriesChecked,
			"valid":           result.Valid,
			"message":         result.Message,
			"broken_at":       result.BrokenAt,
		},
	})

	return &result, nil
}

// GetEntries fetches audit log entries with pagination, filtered by actor/entity.
func (s *AuditService) GetEntries(ctx context.Context, filter repository.AuditFilter) ([]*types.AuditLog, int64, error) {
	return s.repo.GetFiltered(ctx, filter)
}

// GetEntryByID fetches a single audit log entry by ID.
func (s *AuditService) GetEntryByID(ctx context.Context, id int64) (*types.AuditLog, error) {
	return s.repo.GetBySequenceNum(ctx, id)
}
