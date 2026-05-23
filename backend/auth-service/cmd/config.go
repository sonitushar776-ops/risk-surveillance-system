package main

import "os"

// config holds all environment-driven configuration for the auth-service.
type config struct {
	// Server
	ServerPort     string
	AllowedOrigins string

	// Database
	DBHost     string
	DBPort     string
	DBName     string
	DBUser     string
	DBPassword string

	// Redis
	RedisHost     string
	RedisPort     string
	RedisPassword string

	// JWT
	JWTPrivateKeyPath  string
	JWTPublicKeyPath   string
	JWTAccessTokenTTL  string
	JWTRefreshTokenTTL string

	// Kafka
	KafkaBrokers string
}

func loadConfig() config {
	return config{
		ServerPort:         getEnv("SERVER_PORT", "8001"),
		AllowedOrigins:     getEnv("ALLOWED_ORIGINS", "*"),
		DBHost:             getEnv("DB_HOST", "localhost"),
		DBPort:             getEnv("DB_PORT", "5432"),
		DBName:             getEnv("DB_NAME", "rss_db"),
		DBUser:             getEnv("DB_USER", "rss_user"),
		DBPassword:         getEnv("DB_PASSWORD", ""),
		RedisHost:          getEnv("REDIS_HOST", "localhost"),
		RedisPort:          getEnv("REDIS_PORT", "6379"),
		RedisPassword:      getEnv("REDIS_PASSWORD", ""),
		JWTPrivateKeyPath:  getEnv("JWT_PRIVATE_KEY_PATH", "/secrets/jwt_private.pem"),
		JWTPublicKeyPath:   getEnv("JWT_PUBLIC_KEY_PATH", "/secrets/jwt_public.pem"),
		JWTAccessTokenTTL:  getEnv("JWT_ACCESS_TOKEN_TTL", "15m"),
		JWTRefreshTokenTTL: getEnv("JWT_REFRESH_TOKEN_TTL", "168h"),
		KafkaBrokers:       getEnv("KAFKA_BROKERS", "localhost:9092"),
	}
}

func getEnv(key, defaultValue string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return defaultValue
}
