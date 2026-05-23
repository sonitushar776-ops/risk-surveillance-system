// Package middleware provides HTTP middleware for the auth-service.
// Includes JWT authentication, RBAC enforcement, CORS, rate limiting,
// request logging, and panic recovery.
package middleware

import (
	"context"
	"encoding/json"
	"log/slog"
	"net"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/redis/go-redis/v9"

	sharedJWT "github.com/rss/shared/pkg/jwt"
	"github.com/rss/shared/pkg/types"
)

// contextKey is a typed key for storing values in request context.
type contextKey string

const (
	ContextKeyClaims contextKey = "jwt_claims"
)

// AuthMiddleware validates JWT tokens on protected routes.
type AuthMiddleware struct {
	jwtManager  *sharedJWT.Manager
	redisClient *redis.Client
	logger      *slog.Logger
}

// NewAuthMiddleware creates a new AuthMiddleware.
func NewAuthMiddleware(jwtManager *sharedJWT.Manager, redisClient *redis.Client, logger *slog.Logger) *AuthMiddleware {
	return &AuthMiddleware{
		jwtManager:  jwtManager,
		redisClient: redisClient,
		logger:      logger,
	}
}

// RequireAuth wraps a handler to enforce JWT authentication.
func (m *AuthMiddleware) RequireAuth(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		token := extractBearerToken(r)
		if token == "" {
			writeError(w, http.StatusUnauthorized, "AUTH_REQUIRED", "Authorization header missing or malformed")
			return
		}

		claims, err := m.jwtManager.ValidateAccessToken(token)
		if err != nil {
			if err == sharedJWT.ErrTokenExpired {
				writeError(w, http.StatusUnauthorized, "TOKEN_EXPIRED", "Access token has expired")
				return
			}
			writeError(w, http.StatusUnauthorized, "TOKEN_INVALID", "Access token is invalid")
			return
		}

		// Check if token is revoked in Redis (jti-based revocation)
		if m.redisClient != nil {
			revocationKey := "revoked_jti:" + claims.ID
			exists, _ := m.redisClient.Exists(r.Context(), revocationKey).Result()
			if exists > 0 {
				writeError(w, http.StatusUnauthorized, "TOKEN_REVOKED", "Access token has been revoked")
				return
			}
		}

		// Store claims in request context
		ctx := context.WithValue(r.Context(), ContextKeyClaims, claims)
		next(w, r.WithContext(ctx))
	}
}

// RequireRoles returns a middleware that enforces RBAC — the caller must have
// one of the specified roles to proceed.
func (m *AuthMiddleware) RequireRoles(roles ...string) func(http.HandlerFunc) http.HandlerFunc {
	roleSet := make(map[string]bool, len(roles))
	for _, r := range roles {
		roleSet[r] = true
	}

	return func(next http.HandlerFunc) http.HandlerFunc {
		return m.RequireAuth(func(w http.ResponseWriter, r *http.Request) {
			claims := ClaimsFromContext(r.Context())
			if claims == nil {
				writeError(w, http.StatusUnauthorized, "AUTH_REQUIRED", "Not authenticated")
				return
			}
			if !roleSet[string(claims.Role)] {
				writeError(w, http.StatusForbidden, "FORBIDDEN",
					"Your role does not have permission to access this resource")
				return
			}
			next(w, r)
		})
	}
}

// ClaimsFromContext extracts JWT claims from the request context.
func ClaimsFromContext(ctx context.Context) *sharedJWT.Claims {
	c, _ := ctx.Value(ContextKeyClaims).(*sharedJWT.Claims)
	return c
}

// =============================================================================
// Global Middleware
// =============================================================================

// Chain applies a list of middleware functions to an http.Handler.
func Chain(h http.Handler, middlewares ...func(http.Handler) http.Handler) http.Handler {
	// Apply in reverse so the first middleware in the list is outermost
	for i := len(middlewares) - 1; i >= 0; i-- {
		h = middlewares[i](h)
	}
	return h
}

// RequestLogger logs each incoming request with method, path, status, and duration.
func RequestLogger(logger *slog.Logger) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			start := time.Now()
			rw := &responseWriter{ResponseWriter: w, status: http.StatusOK}
			next.ServeHTTP(rw, r)
			logger.Info("http request",
				"method", r.Method,
				"path", r.URL.Path,
				"status", rw.status,
				"duration_ms", time.Since(start).Milliseconds(),
				"ip", extractClientIP(r),
				"user_agent", r.UserAgent(),
			)
		})
	}
}

// CORS adds Cross-Origin Resource Sharing headers.
func CORS(allowedOrigins string) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			origin := r.Header.Get("Origin")
			if allowedOrigins == "*" || strings.Contains(allowedOrigins, origin) {
				w.Header().Set("Access-Control-Allow-Origin", origin)
			}
			w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
			w.Header().Set("Access-Control-Allow-Headers", "Authorization, Content-Type, X-Request-ID")
			w.Header().Set("Access-Control-Max-Age", "86400")

			if r.Method == http.MethodOptions {
				w.WriteHeader(http.StatusNoContent)
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}

// RateLimit implements a simple in-memory token bucket rate limiter per IP address.
// maxPerMinute is the maximum number of requests allowed per minute per IP.
func RateLimit(maxPerMinute int) func(http.Handler) http.Handler {
	type bucket struct {
		tokens   int
		lastSeen time.Time
	}

	var mu sync.Mutex
	buckets := make(map[string]*bucket)

	// Cleanup goroutine — remove stale buckets
	go func() {
		ticker := time.NewTicker(time.Minute)
		for range ticker.C {
			mu.Lock()
			for ip, b := range buckets {
				if time.Since(b.lastSeen) > time.Minute {
					delete(buckets, ip)
				}
			}
			mu.Unlock()
		}
	}()

	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			ip := extractClientIP(r)
			mu.Lock()
			b, ok := buckets[ip]
			if !ok || time.Since(b.lastSeen) > time.Minute {
				b = &bucket{tokens: maxPerMinute, lastSeen: time.Now()}
				buckets[ip] = b
			}
			b.lastSeen = time.Now()
			if b.tokens <= 0 {
				mu.Unlock()
				w.Header().Set("Retry-After", "60")
				writeError(w, http.StatusTooManyRequests, "RATE_LIMITED", "Too many requests")
				return
			}
			b.tokens--
			mu.Unlock()
			next.ServeHTTP(w, r)
		})
	}
}

// RecoverPanic catches panics and returns a 500 error instead of crashing.
func RecoverPanic(logger *slog.Logger) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			defer func() {
				if rec := recover(); rec != nil {
					logger.Error("panic recovered", "panic", rec, "path", r.URL.Path)
					writeError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "An unexpected error occurred")
				}
			}()
			next.ServeHTTP(w, r)
		})
	}
}

// =============================================================================
// Helpers
// =============================================================================

// responseWriter wraps http.ResponseWriter to capture the status code.
type responseWriter struct {
	http.ResponseWriter
	status int
}

func (rw *responseWriter) WriteHeader(code int) {
	rw.status = code
	rw.ResponseWriter.WriteHeader(code)
}

// writeError sends a JSON error response.
func writeError(w http.ResponseWriter, statusCode int, code, message string) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(statusCode)
	json.NewEncoder(w).Encode(types.APIResponse{
		Success: false,
		Error: &types.APIError{
			Code:    code,
			Message: message,
		},
	})
}

// extractBearerToken extracts the JWT from the Authorization header.
func extractBearerToken(r *http.Request) string {
	auth := r.Header.Get("Authorization")
	parts := strings.SplitN(auth, " ", 2)
	if len(parts) != 2 || !strings.EqualFold(parts[0], "bearer") {
		return ""
	}
	return parts[1]
}

// extractClientIP extracts the real client IP, considering proxy headers.
func extractClientIP(r *http.Request) string {
	// Check X-Forwarded-For first (set by nginx)
	if xff := r.Header.Get("X-Forwarded-For"); xff != "" {
		parts := strings.Split(xff, ",")
		return strings.TrimSpace(parts[0])
	}
	// Fallback to X-Real-IP
	if xri := r.Header.Get("X-Real-IP"); xri != "" {
		return xri
	}
	// Fallback to RemoteAddr
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr
	}
	return host
}
