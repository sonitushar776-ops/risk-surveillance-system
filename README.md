# Real-Time Broker Risk & Surveillance System

An institutional-grade, production-ready real-time financial surveillance and risk management platform. Built using a distributed microservice architecture with Go backend engines, Apache Kafka for event-driven telemetry, and a React + TypeScript frontend dashboard, the system is designed to simulate the surveillance platforms used at top-tier brokerages, market compliance divisions, and quantitative trading desks.

---

## Architectural Topology & Event Flow

The system runs on a highly decoupled event-driven model leveraging Nginx as the TLS-terminating API Gateway:

```
                  ┌──────────────────────┐
                  │  Nginx API Gateway   │
                  │     (Port 80/443)    │
                  └──────────┬───────────┘
                             │
       ┌─────────────────────┼─────────────────────┐
       │ (REST)              │ (REST)              │ (REST/WS)
┌──────▼──────┐       ┌──────▼──────┐       ┌──────▼──────┐
│Auth Service │       │Audit Service│       │Risk Engine  │
│ (Port 8001) │       │ (Port 8005) │       │ (Port 8002) │
└─────────────┘       └─────────────┘       └──────┬──────┘
                                                   │
                                            ┌──────▼──────┐
                                            │surveillance-│
                                            │   service   │
                                            │ (Port 8003) │
                                            └──────┬──────┘
                                                   │
                                            ┌──────▼──────┐
                                            │alert-service│
                                            │ (Port 8004) │
                                            └─────────────┘
```

1. **Exchange Telemetry / Trade Feed**: Trades are captured dynamically from multi-broker feeds (Angel One SmartAPI, Upstox v2, Dhan HQ, or Fyers v3) and broadcast to Kafka topic `trade.executed`.
2. **Risk & Leverage Evaluation**: The `risk-engine-service` consumes trades in real time, recalculates gross/net exposures, margin utilizations, and P&L limits, and issues alerts if thresholds are breached.
3. **Behavioral Trade Surveillance**: The `surveillance-service` runs low-latency pattern-matching algorithms to flag manipulative patterns (e.g., wash trading, pump-and-dump, spoofing).
4. **Signed Immutable Alert Logging**: The `alert-service` compiles anomalies, signs them cryptographically using HMAC-SHA256, and stores them.
5. **Tamper-Proof Chained Audit Trail**: The `audit-service` maintains an append-only transaction log where each record is cryptographically linked to the previous entry using SHA-256 hash chaining.

---

## Features & Multi-Broker Support

- **Zero-Fee API Integrations**: Deep native support for the four most prominent free developer APIs in the Indian market:
  - **Angel One SmartAPI v3** (LTP, historical, WebSockets, portfolio)
  - **Upstox UpLink API v2** (Standard OAuth 2.0 redirect flow, LTP/OHLC, Protobuf WebSocket feed)
  - **Dhan HQ API v2** (Personal Access Token-based, direct REST & WebSocket stream)
  - **Fyers API v3** (App ID + 1-day access token, historical candles & tick-by-tick WS stream)
- **Automatic Fallback Chain**: System resolves to first authenticated live broker (Upstox → Angel One → Dhan → Fyers) and falls back to deterministic, market-hours-aware synthetic quotes if credentials are empty.
- **Microservice Telemetry**: Prometheus scrapes metrics from all Go backends to dynamically trace memory, CPU, requests/sec, and Kafka queue lag, represented on real-time Grafana boards.

---

## Local Quickstart Guide

Since CLI tools (such as Node or Docker) run inside your local environment, you should launch the platform directly from your shell. Follow this quickstart guide to get the complete institutional suite running.

### Prerequisites

1. Install [Docker Desktop](https://www.docker.com/products/docker-desktop/) (includes Docker Compose).
2. Install [Node.js v18+](https://nodejs.org/) (for running the frontend dev server natively, optional).

---

### Step 1: Bootstrap Secrets & Environment Files

The microservices require environment files and local private/public RSA keys to sign JWTs. 

#### 1. Generate JWT Signature Keys
Create the directory `infrastructure/secrets/` and generate a standard RS256 private and public key pair:
```bash
mkdir -p infrastructure/secrets
openssl genpkey -algorithm RSA -out infrastructure/secrets/jwt_private.pem -pkeyopt rsa_keygen_bits:2048
openssl rsa -pubout -in infrastructure/secrets/jwt_private.pem -out infrastructure/secrets/jwt_public.pem
```

#### 2. Create Backend Environment Variables
Create a file named `.env` in the root directory (alongside `docker-compose.yml`) containing:
```env
POSTGRES_PASSWORD=rss_secure_password_2025
REDIS_PASSWORD=redis_secure_password_2025
GRAFANA_PASSWORD=grafana_admin_2025
ALERT_HMAC_SECRET=alert_hmac_secret_change_in_production
AUDIT_HMAC_SECRET=audit_hmac_secret_change_in_production
AUDIT_ENCRYPTION_KEY=audit_aes256_key_change_in_production_32b
```

#### 3. Create Frontend Environment Variables
Copy the `.env.example` inside the `frontend` folder to `.env.local`:
```bash
cp frontend/.env.example frontend/.env.local
```
Add your free developer broker credentials to `frontend/.env.local` to connect to live Indian market quotes, or leave them blank to immediately run in realistic synthetic mode.

---

### Step 2: Spin Up the Stack via Docker Compose

In your root directory containing `docker-compose.yml`, execute:
```bash
docker compose up --build
```
This single command builds and boots:
1. **Primary Postgres DB** (port `5432`) & applies initial partitioning schema.
2. **Redis Cache** (port `6379`).
3. **Zookeeper & Apache Kafka** (port `9092`).
4. **Prometheus Monitor** (port `9090`).
5. **Grafana Dashboards** (port `3001`).
6. **Nginx API Gateway** (ports `80`, `443`).
7. **Kafka UI Admin Dashboard** (port `8090`).
8. **All 6 Go Backend Microservices** (`auth`, `risk`, `surveillance`, `alert`, `audit`, `monitoring`).
9. **React Frontend** (port `5173`).

---

### Step 3: Access the Dashboards

Once all containers show a `healthy` status in your console, open your browser:

- **RSS Platform Dashboard**: [http://localhost:5173](http://localhost:5173)  
  *Credentials*: Log in with any demo compliance account, or create an administrator profile.
- **Kafka Administrative Panel (Kafka UI)**: [http://localhost:8090](http://localhost:8090)  
  *Features*: Monitor trade executions, alerts, and audit streams dynamically.
- **Grafana Server Telemetry**: [http://localhost:3001](http://localhost:3001)  
  *Login*: `admin` / `grafana_admin_2025`  
  *Features*: Track Kafka queue latency, service CPU utilization, and Gateway traffic.
- **Prometheus Scraper**: [http://localhost:9090](http://localhost:9090)  
  *Features*: Run custom PromQL queries over the service endpoints.

---

## Native Frontend Launch (Without Docker)

If you wish to run the React + TypeScript frontend dev server natively on your machine to support hot-reloading:

1. Open a terminal in the `frontend` directory:
   ```bash
   cd frontend
   ```
2. Install npm dependencies:
   ```bash
   npm install
   ```
3. Boot the Vite dev server:
   ```bash
   npm run dev
   ```
4. Access the localized hot-reloaded dashboard at [http://localhost:5173](http://localhost:5173).

---

## Tamper-Proof Audit Chain Validation

To test the security of the cryptographically signed hash-chained audit log:
1. Go to the **Audit Log** page on the platform dashboard.
2. Click **Verify Integrity**. The system will replay the SHA-256 chains and report `Valid Chain Structure`.
3. Try to manually edit a cell directly inside the PostgreSQL `audit_logs` table (e.g. modify the payload).
4. Re-run **Verify Integrity**. The audit service will detect the hash signature discrepancy, flag a chain violation alert, and immediately pinpoint the exact record index that was tampered with.
