// Package jwt provides RS256 JWT issuance and validation for the surveillance system.
// Uses asymmetric keys: private key for signing (auth-service only), public key for verification.
package jwt

import (
	"crypto/rsa"
	"errors"
	"fmt"
	"os"
	"time"

	gojwt "github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"

	"github.com/rss/shared/pkg/types"
)

// ErrTokenExpired is returned when a token's expiry has passed.
var ErrTokenExpired = errors.New("token expired")

// ErrTokenInvalid is returned for malformed or tampered tokens.
var ErrTokenInvalid = errors.New("token invalid")

// Claims is the custom JWT payload structure.
type Claims struct {
	gojwt.RegisteredClaims
	UserID   uuid.UUID        `json:"uid"`
	Email    string           `json:"email"`
	Role     types.UserRole   `json:"role"`
	BrokerID *uuid.UUID       `json:"broker_id,omitempty"`
}

// Manager handles JWT creation and validation.
type Manager struct {
	privateKey    *rsa.PrivateKey
	publicKey     *rsa.PublicKey
	accessTTL     time.Duration
	refreshTTL    time.Duration
	issuer        string
}

// NewManagerFromFiles loads RSA keys from PEM files and creates a Manager.
func NewManagerFromFiles(privateKeyPath, publicKeyPath string, accessTTL, refreshTTL time.Duration) (*Manager, error) {
	var (
		privateKey *rsa.PrivateKey
		publicKey  *rsa.PublicKey
		err        error
	)

	// Load private key (only available in auth-service)
	if privateKeyPath != "" {
		privBytes, err := os.ReadFile(privateKeyPath)
		if err != nil {
			return nil, fmt.Errorf("read private key: %w", err)
		}
		privateKey, err = gojwt.ParseRSAPrivateKeyFromPEM(privBytes)
		if err != nil {
			return nil, fmt.Errorf("parse private key: %w", err)
		}
	}

	// Load public key (available in all services for verification)
	pubBytes, err := os.ReadFile(publicKeyPath)
	if err != nil {
		return nil, fmt.Errorf("read public key: %w", err)
	}
	publicKey, err = gojwt.ParseRSAPublicKeyFromPEM(pubBytes)
	if err != nil {
		return nil, fmt.Errorf("parse public key: %w", err)
	}

	return &Manager{
		privateKey: privateKey,
		publicKey:  publicKey,
		accessTTL:  accessTTL,
		refreshTTL: refreshTTL,
		issuer:     "rss-auth-service",
	}, nil
}

// NewManagerFromKeys creates a Manager with in-memory RSA keys (for testing).
func NewManagerFromKeys(privateKey *rsa.PrivateKey, publicKey *rsa.PublicKey) *Manager {
	return &Manager{
		privateKey: privateKey,
		publicKey:  publicKey,
		accessTTL:  15 * time.Minute,
		refreshTTL: 7 * 24 * time.Hour,
		issuer:     "rss-auth-service",
	}
}

// IssueAccessToken creates a signed JWT access token.
func (m *Manager) IssueAccessToken(userID uuid.UUID, email string, role types.UserRole, brokerID *uuid.UUID) (string, time.Time, error) {
	if m.privateKey == nil {
		return "", time.Time{}, errors.New("private key not loaded: cannot issue tokens from this service")
	}

	now := time.Now().UTC()
	expiresAt := now.Add(m.accessTTL)

	claims := Claims{
		RegisteredClaims: gojwt.RegisteredClaims{
			Issuer:    m.issuer,
			Subject:   userID.String(),
			IssuedAt:  gojwt.NewNumericDate(now),
			ExpiresAt: gojwt.NewNumericDate(expiresAt),
			ID:        uuid.New().String(), // JTI for token revocation
		},
		UserID:   userID,
		Email:    email,
		Role:     role,
		BrokerID: brokerID,
	}

	token := gojwt.NewWithClaims(gojwt.SigningMethodRS256, claims)
	signed, err := token.SignedString(m.privateKey)
	if err != nil {
		return "", time.Time{}, fmt.Errorf("sign token: %w", err)
	}

	return signed, expiresAt, nil
}

// ValidateAccessToken parses and validates a JWT access token.
// Returns the claims if valid.
func (m *Manager) ValidateAccessToken(tokenString string) (*Claims, error) {
	token, err := gojwt.ParseWithClaims(tokenString, &Claims{}, func(t *gojwt.Token) (interface{}, error) {
		if _, ok := t.Method.(*gojwt.SigningMethodRSA); !ok {
			return nil, fmt.Errorf("unexpected signing method: %v", t.Header["alg"])
		}
		return m.publicKey, nil
	})
	if err != nil {
		if errors.Is(err, gojwt.ErrTokenExpired) {
			return nil, ErrTokenExpired
		}
		return nil, ErrTokenInvalid
	}

	claims, ok := token.Claims.(*Claims)
	if !ok || !token.Valid {
		return nil, ErrTokenInvalid
	}

	return claims, nil
}

// GenerateRefreshTokenRaw generates a cryptographically random refresh token string.
// The raw token is returned to the client; only its SHA-256 hash is stored.
func GenerateRefreshTokenRaw() (string, error) {
	b := make([]byte, 32)
	_, err := randRead(b)
	if err != nil {
		return "", fmt.Errorf("generate refresh token: %w", err)
	}
	return encodeHex(b), nil
}

// HashRefreshToken computes the SHA-256 hash of a raw refresh token for storage.
func HashRefreshToken(raw string) string {
	return hashSHA256Hex(raw)
}
