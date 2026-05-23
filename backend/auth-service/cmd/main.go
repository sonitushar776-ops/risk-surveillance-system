// Package main is the entrypoint for the auth-service microservice.
// The auth-service handles authentication, JWT issuance, token refresh,
// and RBAC enforcement for the Risk Surveillance System.
package main

import (
	"context"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/rss/auth-service/internal/handler"
	"github.com/rss/auth-service/internal/middleware"
	"github.com/rss/auth-service/internal/repository"
	"github.com/rss/auth-service/internal/service"
	sharedDB "github.com/rss/shared/pkg/db"
	sharedJWT "github.com/rss/shared/pkg/jwt"
	sharedKafka "github.com/rss/shared/pkg/kafka"
)

func main() {
	// -------------------------------------------------------------------------
	// Logger (structured JSON logging for production)
	// -------------------------------------------------------------------------
	logger := slog.New(slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{
		Level: slog.LevelInfo,
	}))
	slog.SetDefault(logger)

	// -------------------------------------------------------------------------
	// Configuration from environment
	// -------------------------------------------------------------------------
	cfg := loadConfig()

	// -------------------------------------------------------------------------
	// Database
	// -------------------------------------------------------------------------
	db, err := sharedDB.NewPostgresPool(sharedDB.Config{
		Host:     cfg.DBHost,
		Port:     cfg.DBPort,
		Name:     cfg.DBName,
		User:     cfg.DBUser,
		Password: cfg.DBPassword,
		MaxConns: 20,
	})
	if err != nil {
		logger.Error("failed to connect to postgres", "error", err)
		os.Exit(1)
	}
	defer db.Close()
	logger.Info("connected to postgres")

	// -------------------------------------------------------------------------
	// Redis
	// -------------------------------------------------------------------------
	redisClient, err := sharedDB.NewRedisClient(sharedDB.RedisConfig{
		Host:     cfg.RedisHost,
		Port:     cfg.RedisPort,
		Password: cfg.RedisPassword,
	})
	if err != nil {
		logger.Error("failed to connect to redis", "error", err)
		os.Exit(1)
	}
	defer redisClient.Close()
	logger.Info("connected to redis")

	// -------------------------------------------------------------------------
	// JWT Manager
	// -------------------------------------------------------------------------
	accessTTL, _ := time.ParseDuration(cfg.JWTAccessTokenTTL)
	refreshTTL, _ := time.ParseDuration(cfg.JWTRefreshTokenTTL)
	if accessTTL == 0 {
		accessTTL = 15 * time.Minute
	}
	if refreshTTL == 0 {
		refreshTTL = 7 * 24 * time.Hour
	}

	jwtManager, err := sharedJWT.NewManagerFromFiles(
		cfg.JWTPrivateKeyPath,
		cfg.JWTPublicKeyPath,
		accessTTL,
		refreshTTL,
	)
	if err != nil {
		logger.Error("failed to load JWT keys", "error", err)
		os.Exit(1)
	}
	logger.Info("JWT manager initialized", "access_ttl", accessTTL, "refresh_ttl", refreshTTL)

	// -------------------------------------------------------------------------
	// Kafka Producer (for audit events)
	// -------------------------------------------------------------------------
	kafkaProducer, err := sharedKafka.NewProducer(sharedKafka.Config{
		Brokers: cfg.KafkaBrokers,
		GroupID: "auth-service",
	}, logger)
	if err != nil {
		logger.Error("failed to create kafka producer", "error", err)
		os.Exit(1)
	}
	defer kafkaProducer.Close()

	// -------------------------------------------------------------------------
	// Dependency injection
	// -------------------------------------------------------------------------
	userRepo := repository.NewUserRepository(db)
	tokenRepo := repository.NewRefreshTokenRepository(db, redisClient)
	authSvc := service.NewAuthService(userRepo, tokenRepo, jwtManager, kafkaProducer, logger)
	authHandler := handler.NewAuthHandler(authSvc, logger)
	userHandler := handler.NewUserHandler(authSvc, logger)

	authMiddleware := middleware.NewAuthMiddleware(jwtManager, redisClient, logger)

	// -------------------------------------------------------------------------
	// HTTP Router
	// -------------------------------------------------------------------------
	mux := http.NewServeMux()

	// Public routes
	mux.HandleFunc("POST /api/v1/auth/login", authHandler.Login)
	mux.HandleFunc("POST /api/v1/auth/refresh", authHandler.RefreshToken)
	mux.HandleFunc("POST /api/v1/auth/logout", authMiddleware.RequireAuth(authHandler.Logout))

	// Health check
	mux.HandleFunc("GET /health", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusOK)
		w.Write([]byte(`{"status":"healthy","service":"auth-service"}`))
	})

	// Protected routes — require authentication
	mux.HandleFunc("GET /api/v1/users/me", authMiddleware.RequireAuth(userHandler.GetCurrentUser))
	mux.HandleFunc("PUT /api/v1/users/me/password", authMiddleware.RequireAuth(userHandler.ChangePassword))

	// Admin-only routes
	mux.HandleFunc("GET /api/v1/users", authMiddleware.RequireRoles("admin")(userHandler.ListUsers))
	mux.HandleFunc("POST /api/v1/users", authMiddleware.RequireRoles("admin")(userHandler.CreateUser))
	mux.HandleFunc("PUT /api/v1/users/{id}", authMiddleware.RequireRoles("admin")(userHandler.UpdateUser))
	mux.HandleFunc("DELETE /api/v1/users/{id}", authMiddleware.RequireRoles("admin")(userHandler.DeleteUser))

	// Token validation (used by other services via internal HTTP)
	mux.HandleFunc("POST /internal/auth/validate", authMiddleware.RequireAuth(authHandler.ValidateToken))

	// Apply global middleware
	handler := middleware.Chain(
		mux,
		middleware.RequestLogger(logger),
		middleware.CORS(cfg.AllowedOrigins),
		middleware.RateLimit(100), // 100 req/min per IP
		middleware.RecoverPanic(logger),
	)

	// -------------------------------------------------------------------------
	// HTTP Server
	// -------------------------------------------------------------------------
	srv := &http.Server{
		Addr:         ":" + cfg.ServerPort,
		Handler:      handler,
		ReadTimeout:  10 * time.Second,
		WriteTimeout: 10 * time.Second,
		IdleTimeout:  60 * time.Second,
	}

	// -------------------------------------------------------------------------
	// Graceful shutdown
	// -------------------------------------------------------------------------
	serverErrors := make(chan error, 1)
	go func() {
		logger.Info("auth-service starting", "port", cfg.ServerPort)
		serverErrors <- srv.ListenAndServe()
	}()

	quit := make(chan os.Signal, 1)
	signal.Notify(quit, os.Interrupt, syscall.SIGTERM)

	select {
	case err := <-serverErrors:
		logger.Error("server error", "error", err)
		os.Exit(1)
	case sig := <-quit:
		logger.Info("shutdown signal received", "signal", sig)
	}

	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()

	if err := srv.Shutdown(ctx); err != nil {
		logger.Error("graceful shutdown failed", "error", err)
	}

	logger.Info("auth-service stopped")
}
