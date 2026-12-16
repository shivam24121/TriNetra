# TRINETRA Architecture & Engineering Decisions

## 1. System Topology

```mermaid
flowchart LR
  UI["React + Leaflet C4ISR Console (:5173)"] -->|REST + JWT| GW["API Gateway (:8080)"]
  UI <-->|STOMP / SockJS| WS["WebSocket Gateway (:8088)"]
  GW --> AUTH["Auth Service (:8081)"]
  GW --> AC["Aircraft Service (:8082)"]
  GW --> MSN["Mission Service (:8087)"]
  SIM["Simulation Service (:8084, 75ms)"] -->|aircraft-telemetry| K[("Apache Kafka")]
  RAD["Radar Service (:8083, 100ms)"] -->|radar-detections| K
  K --> AC
  K --> AI["AI Prediction Service (:8085)"]
  K --> CMB["Combat Service (:8086)"]
  CMB -->|Resilience4j CB| MSN
  CMB -->|combat-events| K
  K --> WS
  AC --> R[("Redis (30s TTL)")]
  AI --> R
  AUTH --> PG[("PostgreSQL")]
  MSN --> PG
  EDGE["Edge Node Service (:8089)"] <-->|Telemetry / Escalation| K
```

## 2. Resilience4j Circuit Breaker Flow

```mermaid
sequenceDiagram
  participant Combat as Combat Service (:8086)
  participant CB as Resilience4j CircuitBreaker
  participant Mission as Mission Service (:8087)
  participant Kafka as Kafka (combat-events)

  Combat->>CB: updateMissionStatus()
  alt Failure rate < 50% (CLOSED)
    CB->>Mission: POST /api/missions/complete
    Mission-->>CB: 200 OK
  else Failure rate >= 50% over 5 calls (OPEN)
    CB-->>Combat: CallNotPermittedException
    Combat->>Kafka: Publish INTERCEPTION_FAILED fallback event
  end
```

## 3. Architecture Decision Records (ADRs)

### ADR-001: Redis Hash + 30s TTL for High-Frequency Telemetry
- **Context:** 20+ aircraft emit telemetry every `75ms` (~266+ writes/sec before scaling).
- **Decision:** Store live positional hashes (`aircraft:{id}`, `enemy:{id}`) and trajectory paths (`prediction:{id}`) in Redis with a `30s` TTL, while keeping durable records (users, mission audit trail) in PostgreSQL.
- **Tradeoff:** Stale contacts expire automatically without cleanup jobs; if Redis restarts, the simulation repopulates live state within one tick cycle.

### ADR-002: Kafka Event Fan-Out Over Point-to-Point REST
- **Context:** Telemetry from `simulation-service` and `radar-service` must reach `aircraft-service`, `ai-prediction-service`, `combat-service`, and `websocket-gateway` independently.
- **Decision:** Publish keyed events (`aircraftId`, `enemyId`) to Kafka topics with isolated consumer groups per microservice.
- **Tradeoff:** Adds broker operational overhead, but decouples producer tick cadence from slower downstream consumers and enables horizontal partition scaling.

### ADR-003: Edge Node Autonomous Defense with 3-Second Veto Window
- **Context:** Forward SAM batteries cannot wait for central cloud round-trips during high-speed ingress or link degradation.
- **Decision:** `edge-node-service` (`:8089`) executes local threat scoring and opens a 3-second human-in-the-loop veto window before firing, escalating to central command when ordnance is depleted.
- **Tradeoff:** Balances sub-second tactical reaction with positive human override control.
