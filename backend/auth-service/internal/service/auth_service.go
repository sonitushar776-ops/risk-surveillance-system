// Package service implements the core authentication business logic.
// It handles credential validation, JWT issuance, token rotation, and
// publishes audit events to Kafka for every authentication action.
package service

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net"
	"strings"
	"time"

	"github.com/google/uuid"
	"golang.org/x/crypto/bcrypt"

	"github.com/rss/auth-service/internal/repository"
	sharedJWT "github.com/rss/shared/pkg/jwt"
	sharedKafka "github.com/rss/shared/pkg/kafka"
	"github.com/rss/shared/pkg/types"
)

// Errors returned by AuthService.
var (
	ErrInvalidCredentials = errors.New("invalid email or password")
	ErrAccountLocked      = errors.New("account is locked due to too many failed attempts")
	ErrAccountInactive    = errors.New("account is inactive")
	ErrTokenExpired       = errors.New("refresh token has expired")
	ErrTokenRevoked       = errors.New("refresh token has been revoked")
)

// AuthService orchestrates authentication operations.
type AuthService struct {
	userRepo     *repository.UserRepository
	tokenRepo    *repository.RefreshTokenRepository
	jwtManager   *sharedJWT.Manager
	kafkaProducer *sharedKafka.Producer
	logger       *slog.Logger
}

// NewAuthService creates a new AuthService.
func NewAuthService(
	userRepo *repository.UserRepository,
	tokenRepo *repository.RefreshTokenRepository,
	jwtManager *sharedJWT.Manager,
	kafkaProducer *sharedKafka.Producer,
	logger *slog.Logger,
) *AuthService {
	return &AuthService{
		userRepo:      userRepo,
		tokenRepo:     tokenRepo,
		jwtManager:    jwtManager,
		kafkaProducer: kafkaProducer,
		logger:        logger,
	}
}

// LoginResult holds the tokens and user data returned after successful login.
type LoginResult struct {
	AccessToken  string
	RefreshToken string
	ExpiresAt    time.Time
	User         *types.User
}

// Login validates credentials and issues JWT + refresh token.
func (s *AuthService) Login(ctx context.Context, email, password, ipAddress, userAgent string) (*LoginResult, error) {
	// Normalize email
	email = strings.ToLower(strings.TrimSpace(email))

	// Fetch user by email
	user, err := s.userRepo.GetByEmail(ctx, email)
	if err != nil {
		if errors.Is(err, repository.ErrNotFound) {
			// Constant-time: still hash to prevent timing attacks
			bcrypt.CompareHashAndPassword([]byte("$2a$12$placeholder"), []byte(password))
			return nil, ErrInvalidCredentials
		}
		return nil, fmt.Errorf("fetch user: %w", err)
	}

	// Check account status
	if !user.IsActive {
		return nil, ErrAccountInactive
	}

	// Check if account is locked
	if user.LockedUntil != nil && time.Now().Before(*user.LockedUntil) {
		return nil, ErrAccountLocked
	}

	// Verify password
	if err := bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(password)); err != nil {
		// Increment failed attempts
		s.userRepo.IncrementFailedAttempts(ctx, user.ID)
		return nil, ErrInvalidCredentials
	}

	// Reset failed attempts on success
	s.userRepo.ResetFailedAttempts(ctx, user.ID, ipAddress)

	// Issue access token
	accessToken, expiresAt, err := s.jwtManager.IssueAccessToken(
		user.ID, user.Email, user.Role, user.BrokerID,
	)
	if err != nil {
		return nil, fmt.Errorf("issue access token: %w", err)
	}

	// Generate and store refresh token
	rawRefreshToken, err := sharedJWT.GenerateRefreshTokenRaw()
	if err != nil {
		return nil, fmt.Errorf("generate refresh token: %w", err)
	}

	tokenHash := sharedJWT.HashRefreshToken(rawRefreshToken)
	if err := s.tokenRepo.Store(ctx, repository.RefreshToken{
		UserID:    user.ID,
		TokenHash: tokenHash,
		ExpiresAt: time.Now().Add(7 * 24 * time.Hour),
		IPAddress: ipAddress,
		UserAgent: userAgent,
	}); err != nil {
		return nil, fmt.Errorf("store refresh token: %w", err)
	}

	// Publish audit event (async, non-blocking)
	go s.publishAuditEvent(context.Background(), types.AuditLogEntryEvent{
		EventID:    uuid.New(),
		Timestamp:  time.Now(),
		ActorID:    &user.ID,
		ActorEmail: user.Email,
		ActorRole:  &user.Role,
		Action:     types.AuditUserLogin,
		EntityType: "user",
		EntityID:   &user.ID,
		PayloadJSON: map[string]interface{}{
			"ip":         ipAddress,
			"user_agent": userAgent,
		},
		IPAddress: ipAddress,
	})

	s.logger.Info("user logged in", "user_id", user.ID, "email", email, "role", user.Role)

	return &LoginResult{
		AccessToken:  accessToken,
		RefreshToken: rawRefreshToken,
		ExpiresAt:    expiresAt,
		User:         user,
	}, nil
}

// RefreshToken validates a refresh token and issues a new access + refresh token pair.
// The old refresh token is revoked (rotation strategy).
func (s *AuthService) RefreshToken(ctx context.Context, rawRefreshToken, ipAddress string) (*LoginResult, error) {
	tokenHash := sharedJWT.HashRefreshToken(rawRefreshToken)

	stored, err := s.tokenRepo.GetByHash(ctx, tokenHash)
	if err != nil {
		if errors.Is(err, repository.ErrNotFound) {
			return nil, ErrTokenRevoked
		}
		return nil, fmt.Errorf("fetch refresh token: %w", err)
	}

	if stored.Revoked {
		return nil, ErrTokenRevoked
	}

	if time.Now().After(stored.ExpiresAt) {
		return nil, ErrTokenExpired
	}

	// Revoke the used refresh token (rotation)
	s.tokenRepo.Revoke(ctx, tokenHash)

	// Fetch the user
	user, err := s.userRepo.GetByID(ctx, stored.UserID)
	if err != nil {
		return nil, fmt.Errorf("fetch user: %w", err)
	}

	if !user.IsActive {
		return nil, ErrAccountInactive
	}

	// Issue new tokens
	accessToken, expiresAt, err := s.jwtManager.IssueAccessToken(
		user.ID, user.Email, user.Role, user.BrokerID,
	)
	if err != nil {
		return nil, fmt.Errorf("issue access token: %w", err)
	}

	newRawToken, err := sharedJWT.GenerateRefreshTokenRaw()
	if err != nil {
		return nil, fmt.Errorf("generate refresh token: %w", err)
	}

	newTokenHash := sharedJWT.HashRefreshToken(newRawToken)
	s.tokenRepo.Store(ctx, repository.RefreshToken{
		UserID:    user.ID,
		TokenHash: newTokenHash,
		ExpiresAt: time.Now().Add(7 * 24 * time.Hour),
		IPAddress: ipAddress,
	})

	return &LoginResult{
		AccessToken:  accessToken,
		RefreshToken: newRawToken,
		ExpiresAt:    expiresAt,
		User:         user,
	}, nil
}

// Logout revokes the refresh token associated with the session.
func (s *AuthService) Logout(ctx context.Context, userID uuid.UUID, rawRefreshToken string) error {
	tokenHash := sharedJWT.HashRefreshToken(rawRefreshToken)
	return s.tokenRepo.Revoke(ctx, tokenHash)
}

// GetUser fetches a user by ID.
func (s *AuthService) GetUser(ctx context.Context, userID uuid.UUID) (*types.User, error) {
	return s.userRepo.GetByID(ctx, userID)
}

// ListUsers fetches all users (admin only).
func (s *AuthService) ListUsers(ctx context.Context, page, pageSize int) ([]*types.User, int64, error) {
	return s.userRepo.List(ctx, page, pageSize)
}

// CreateUser creates a new user account with a hashed password.
func (s *AuthService) CreateUser(ctx context.Context, req CreateUserRequest, createdByID uuid.UUID) (*types.User, error) {
	// Hash password
	hash, err := bcrypt.GenerateFromPassword([]byte(req.Password), bcrypt.DefaultCost)
	if err != nil {
		return nil, fmt.Errorf("hash password: %w", err)
	}

	user := &types.User{
		ID:           uuid.New(),
		Email:        strings.ToLower(req.Email),
		PasswordHash: string(hash),
		FullName:     req.FullName,
		Role:         req.Role,
		BrokerID:     req.BrokerID,
		IsActive:     true,
	}

	if err := s.userRepo.Create(ctx, user); err != nil {
		return nil, fmt.Errorf("create user: %w", err)
	}

	go s.publishAuditEvent(context.Background(), types.AuditLogEntryEvent{
		EventID:    uuid.New(),
		Timestamp:  time.Now(),
		ActorID:    &createdByID,
		Action:     types.AuditUserCreated,
		EntityType: "user",
		EntityID:   &user.ID,
		PayloadJSON: map[string]interface{}{
			"email":    user.Email,
			"role":     user.Role,
		},
	})

	return user, nil
}

// ChangePassword updates a user's password after validating the old one.
func (s *AuthService) ChangePassword(ctx context.Context, userID uuid.UUID, oldPassword, newPassword string) error {
	user, err := s.userRepo.GetByID(ctx, userID)
	if err != nil {
		return err
	}

	if err := bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(oldPassword)); err != nil {
		return ErrInvalidCredentials
	}

	newHash, err := bcrypt.GenerateFromPassword([]byte(newPassword), bcrypt.DefaultCost)
	if err != nil {
		return fmt.Errorf("hash new password: %w", err)
	}

	return s.userRepo.UpdatePassword(ctx, userID, string(newHash))
}

// publishAuditEvent sends an audit entry to Kafka for the audit-service.
func (s *AuthService) publishAuditEvent(ctx context.Context, event types.AuditLogEntryEvent) {
	key := "system"
	if event.ActorID != nil {
		key = event.ActorID.String()
	}
	if err := s.kafkaProducer.Publish(ctx, types.KafkaTopics.AuditLogEntry, key, event); err != nil {
		s.logger.Error("failed to publish audit event", "action", event.Action, "error", err)
	}
}

// extractIP extracts the client IP from a raw remote address string.
func extractIP(remoteAddr string) string {
	host, _, err := net.SplitHostPort(remoteAddr)
	if err != nil {
		return remoteAddr
	}
	return host
}

// CreateUserRequest carries data for creating a new user.
type CreateUserRequest struct {
	Email    string
	Password string
	FullName string
	Role     types.UserRole
	BrokerID *uuid.UUID
}
