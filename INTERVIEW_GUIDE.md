# 🎖️ TRINETRA — Complete Interview Preparation Guide

> **AI-Powered Distributed Real-Time Airspace Surveillance & Fighter Command Platform**
> *Prepared for: Resume Top Project Interview Questions*

---

## 📌 TABLE OF CONTENTS
1. [Project Overview – The Elevator Pitch](#1-project-overview)
2. [Why I Built This – Problem Statement](#2-why-i-built-this)
3. [Tech Stack — What, Why & Alternatives](#3-tech-stack)
4. [Architecture & Workflow Deep Dive](#4-architecture--workflow)
5. [Microservices Breakdown](#5-microservices-breakdown)
6. [Real-Time Data Flow](#6-real-time-data-flow)
7. [AI / Prediction Logic Explained](#7-ai--prediction-logic)
8. [Security Design](#8-security-design)
9. [Resilience & Fault Tolerance](#9-resilience--fault-tolerance)
10. [Docker & Deployment](#10-docker--deployment)
11. [Interview Q&A — 50+ Questions with Answers](#11-interview-qa)
12. [Key Numbers to Memorize](#12-key-numbers-to-memorize)

---

## 1. PROJECT OVERVIEW

### One-Line Pitch
> "TRINETRA is a production-grade distributed air defense command simulation that demonstrates real-time streaming, microservices architecture, AI trajectory prediction, and WebSocket push coordination — built entirely with Java Spring Boot, Apache Kafka, Redis, PostgreSQL, and a React tactical map UI."

### Full Description
TRINETRA (meaning "three eyes" in Sanskrit — symbolizing 360° all-seeing awareness) is a **real-time airspace surveillance and command platform** modeled after actual Air Defense Command systems like SAGE (US) or India's IACCS.

It simulates:
- **20 friendly aircraft** flying over Indian airspace, tracked every 75ms
- **10+ enemy contacts** detected by distributed radar stations
- **AI-driven trajectory prediction** to rank threats and predict flight paths 60 seconds ahead
- **Automated mission assignment** — scrambling fighters to intercept threats
- **Combat resolution** — simulating intercept success/failure with circuit breaker protection
- **Live tactical map** with STOMP WebSocket push — every event seen on screen in near real-time

This is NOT a simple CRUD app. It is a full **event-driven distributed system** that demonstrates:
- Microservices inter-communication via **Kafka** (async) and **REST** (sync)
- **Redis** as an ultra-fast positional cache with TTL-based auto-expiry
- **Spring Cloud Gateway** as the single entry point with JWT auth and rate limiting
- **Resilience4j** for circuit breaking
- Full **Docker Compose** orchestration of 15+ containers

---

## 2. WHY I BUILT THIS

### The Problem I Wanted to Solve
Most Java backend projects at the beginner-intermediate level are CRUD applications — a simple REST API with a database. They do NOT demonstrate:
- How services communicate at scale
- How real-time data is pushed to clients without polling
- How to handle failures gracefully (circuit breaker pattern)
- How microservices are deployed and orchestrated independently
- How caching reduces database load in high-frequency read scenarios

### My Goal
I wanted to build a project that:
1. **Demonstrates senior-level architecture thinking** (not just "I can build a REST API")
2. **Uses a domain complex enough** to justify microservices (air defense has many independent subsystems — radar, combat, mission planning, AI, telemetry)
3. **Shows real-world engineering patterns** — event streaming, pub/sub, JWT auth, Docker, RBAC, fault tolerance
4. **Is visually striking** — the tactical map with live moving aircraft makes it immediately impressive in demos

### Problem It Solves (Real-World Context)
In real air defense:
- Multiple radar stations generate thousands of detections per second
- Each detection must be cross-referenced, threat-scored, and mission-assigned — all in milliseconds
- Commands must be relayed to pilots in real time with no data loss
- Systems must be fault-tolerant — a single radar going down cannot collapse the entire network

TRINETRA demonstrates that I can **architect and implement** exactly this kind of system — just in simulation form.

---

## 3. TECH STACK

### Complete Technology Table

| Technology | What I Used It For | Why I Chose It | Alternatives |
|---|---|---|---|
| **Java 17** | All backend services | Industry-standard for enterprise backends; strong typing, JVM performance | Kotlin, Go, Node.js |
| **Spring Boot 3.2** | REST APIs, service logic | Auto-configuration, massive ecosystem, production-ready out of box | Quarkus, Micronaut, Vert.x |
| **Spring Cloud Gateway** | API Gateway (entry point) | Reactive, integrates with Spring Security, easy route config | Kong, Nginx, AWS API Gateway, Traefik |
| **Spring Security + JWT** | Auth, RBAC | Stateless authentication, standard for microservices | OAuth2/Keycloak, Auth0, Okta |
| **Apache Kafka** | Event streaming bus | High-throughput, durable, decouples producers from consumers | RabbitMQ, ActiveMQ, AWS SQS, Pulsar |
| **Redis 7.2** | Real-time position cache | Sub-millisecond reads, TTL-based auto-expiry, Hash type for telemetry | Memcached, Hazelcast, Caffeine (in-memory) |
| **PostgreSQL 15** | Persistent storage | ACID compliance, relational integrity for missions/users/aircraft | MySQL, MongoDB, CockroachDB |
| **Resilience4j** | Circuit breaker | Lightweight, Spring Boot native, no external dependency | Hystrix (deprecated), Sentinel |
| **React 18 + Vite** | Frontend SPA | Fast HMR, modern JSX, large ecosystem | Angular, Vue.js, Next.js |
| **Leaflet.js** | Interactive tactical map | Lightweight, OpenStreetMap compatible, no paid token needed | Mapbox GL JS, Google Maps, OpenLayers |
| **STOMP over WebSocket** | Real-time frontend push | Pub/sub semantics, Spring WebSocket native support | Socket.io, SSE (Server-Sent Events), Long polling |
| **Vitest** | Frontend unit testing | Fast Vite-native test runner for geospatial math, AI scoring, stores, and circuit breaker logic | Jest |
| **GitHub Actions** | CI pipeline | Automated `npm test`, `tsc && vite build`, and Maven `test-compile` on push/PR | Jenkins, GitLab CI |
| **Docker + Docker Compose** | Container orchestration | Reproducible environments, single command startup | Kubernetes (overkill for dev), Podman |
| **Maven** | Build tool | Industry standard for Java/Spring projects | Gradle |
| **TypeScript** | Frontend type safety | Prevents runtime errors, better IDE support | Plain JavaScript |

### Why Kafka Over RabbitMQ?
> "I chose Kafka because it is a **durable, replayed log** — if the WebSocket gateway goes down and comes back up, it can replay missed radar detection events from the last hour. RabbitMQ deletes messages once consumed. For a real-time surveillance system where no detection should be lost, Kafka's durability and consumer group isolation were the right fit."

### Why Redis Over a Database for Positions?
> "Aircraft positions update every 75ms. Reading from PostgreSQL at that frequency would create ~13 reads/second PER aircraft — 13 × 20 = 260 DB reads/second minimum. Redis handles this in microseconds with zero disk I/O. I also set a 30-second TTL on positional data — if an aircraft stops sending telemetry, its position auto-expires, which is exactly the right behavior."

### Why Spring Boot Over Node.js?
> "Spring Boot gives me strong typing, mature Kafka/Redis integrations, Spring Security for JWT/RBAC out of the box, and Resilience4j for circuit breaking — all without writing boilerplate. For a system with 10 microservices, consistency and tooling matter more than raw startup speed."

---

## 4. ARCHITECTURE & WORKFLOW

### High-Level Architecture Diagram
```
                      ┌──────────────────────────────────┐
                      │   React Frontend (Port 5173)      │
                      │   Leaflet.js Tactical Map         │
                      └────────┬─────────────┬────────────┘
                               │ REST/JWT     │ WebSocket STOMP
                               ▼             ▼
                      ┌────────────────────────────────────┐
                      │  API Gateway (Spring Cloud : 8080) │
                      │  JWT Validation | Rate Limiting    │
                      │  Route to downstream services      │
                      └──┬───┬───┬───┬───┬───┬────────────┘
                         │   │   │   │   │   │
              ┌──────────┘   │   │   │   │   └──────────┐
              ▼              ▼   ▼   ▼   ▼              ▼
        Auth         Aircraft  Radar  Mission  Combat  Simulation
        :8081          :8082   :8083   :8087   :8086     :8084
              │          │       │       │       │
              └──────────┴───────┴───────┴───────┴──────────┐
                                                             │
                              ┌──────────────────────────────┘
                              │
                     ┌────────▼────────┐
                     │  Apache Kafka   │  ← Event Bus
                     │  (4 Topics)     │
                     └────────┬────────┘
                              │
              ┌───────────────┼───────────────┐
              ▼               ▼               ▼
          Redis           PostgreSQL    AI Prediction
       (Position         (Persistent    Service :8085
        Cache TTL)         Storage)
              │
              ▼
     WebSocket Gateway :8088
       Kafka → STOMP Push
              │
              ▼
         React Frontend
      (Live Map Updates)
```

### Complete End-to-End Workflow (Step by Step)

#### Step 1 — Authentication
1. User opens browser at `http://localhost:5173`
2. User registers → `POST /api/auth/register` → Auth Service creates user in `auth_db` (PostgreSQL)
3. User logs in → `POST /api/auth/login` → Auth Service returns **JWT token**
4. All subsequent API calls include `Authorization: Bearer <token>` header
5. API Gateway validates JWT on every request before routing

#### Step 2 — Aircraft Simulation Starts
1. **Simulation Service** (Port 8084) runs a **75ms tick engine** (Java `ScheduledExecutorService`)
2. Every 75ms, it:
   - Updates position of 20 friendly aircraft using heading + speed + physics
   - Updates position of 10 enemy aircraft
   - Publishes each update to **Kafka topic: `aircraft-telemetry`**
3. **Aircraft Service** (Port 8082) consumes `aircraft-telemetry`:
   - Writes position to **Redis** Hash (`aircraft:{id}`) with 30s TTL
   - Updates PostgreSQL record (for persistent history)
4. **WebSocket Gateway** (Port 8088) also consumes `aircraft-telemetry`:
   - Forwards to STOMP topic `/topic/airspace`
   - Frontend receives it and moves the aircraft marker on the Leaflet map

#### Step 3 — Radar Detection
1. **Radar Service** (Port 8083) runs a **100ms scan** loop
2. For each enemy aircraft within radar range of any of 5 radar stations, it publishes to **Kafka: `radar-detections`**
3. **AI Prediction Service** (Port 8085) consumes `radar-detections`:
   - Computes 12-waypoint trajectory (5s intervals up to 60s ahead)
   - Calculates threat score (0.5×threat + 0.3×speed + 0.2×proximity)
   - Stores trajectory in Redis (`prediction:{id}`) with 30s TTL
4. **WebSocket Gateway** forwards detections to `/topic/threats` → Frontend draws red enemy icons + dashed prediction lines

#### Step 4 — Mission Assignment
1. When threat score exceeds threshold, **Combat Service** triggers mission assignment
2. **Mission Service** (Port 8087) creates a mission record: `{aircraftId, enemyId, missionType=INTERCEPT}`
3. Mission published to Kafka: `mission-events`
4. WebSocket Gateway → `/topic/missions` → Frontend panel shows active mission

#### Step 5 — Combat Resolution
1. **Combat Service** (Port 8086) simulates intercept:
   - Checks if friendly aircraft is within intercept range of enemy
   - Probability-based outcome (success/failure)
   - Publishes to Kafka: `combat-events`
2. **Resilience4j circuit breaker** on Combat Service → Mission Service call:
   - Opens after 50% failures over 5 calls
   - Waits 10 seconds before retry
   - Falls back to publishing `INTERCEPTION_FAILED` event to Kafka
3. Frontend shows combat result in event log panel

#### Step 6 — Edge Node Defense (Advanced)
1. **Edge Node Service** (Port 8089) simulates a border radar + SAM battery
   - Located at Northern LOC (Lat: 33.5, Lng: 74.5)
   - Equipped with 6 AKASH SAM missiles
   - Scans every 500ms, defends every 200ms
2. Autonomous — does not require central command for intercept decisions

---

## 5. MICROSERVICES BREAKDOWN

### Why Microservices for This Domain?
> "Air defense has naturally decoupled subsystems — radar is physically separate from combat computers, mission planning runs on different hardware from telemetry. Microservices reflect this real-world decomposition. Each service can be scaled independently — radar detection may need 10x more compute during a surge than mission planning."

### Service-by-Service Deep Dive

#### 🔐 Auth Service (8081)
- **Responsibility**: User registration, login, JWT generation
- **Database**: `auth_db` in PostgreSQL (users table)
- **Spring Security**: BCrypt password hashing
- **JWT**: Signed with HS256, 24-hour expiry
- **RBAC Roles**: COMMANDER, ANALYST, OBSERVER

#### ✈️ Aircraft Service (8082)
- **Responsibility**: Friendly aircraft registry + live position tracking
- **Database**: `aircraft_db` (PostgreSQL for persistent records)
- **Redis**: `aircraft:{id}` Hash — speed, altitude, heading, fuel, lat, lng (TTL 30s)
- **Kafka Consumer**: `aircraft-telemetry` group
- **Key Endpoint**: `GET /api/aircraft/positions/live` — reads from Redis, not DB

#### 📡 Radar Service (8083)
- **Responsibility**: Enemy detection across 5 radar stations
- **Logic**: Haversine distance formula to check if enemy is within radar range (200km default)
- **Kafka Producer**: `radar-detections` topic
- **Database**: `radar_db` (detection history)

#### ⚙️ Simulation Service (8084)
- **Responsibility**: The engine — moves all aircraft every 75ms
- **No Database**: Stateless — purely computes physics and publishes
- **Physics**: `dLat = speed × cos(heading) × dt`, `dLng = speed × sin(heading) × dt / cos(lat)`
- **Kafka Producer**: `aircraft-telemetry` topic (30 msgs/sec for 20 aircraft = 600 msgs/min)

#### 🧠 AI Prediction Service (8085)
- **Responsibility**: Enemy trajectory prediction + threat scoring
- **Algorithm**: Dead-reckoning with weighted multi-factor scoring
- **Redis**: Stores 12-point trajectory JSON with 30s TTL
- **Kafka Consumer**: `radar-detections`

#### ⚔️ Combat Service (8086)
- **Responsibility**: Intercept simulation + circuit breaker
- **Resilience4j**: Circuit breaker to Mission Service
- **Kafka Producer**: `combat-events`

#### 📋 Mission Service (8087)
- **Responsibility**: Mission CRUD, lifecycle management (ASSIGNED→IN_PROGRESS→COMPLETED/FAILED)
- **Database**: `mission_db` (PostgreSQL)
- **Kafka Consumer + Producer**: `combat-events` consumer, `mission-events` producer

#### 🔌 WebSocket Gateway (8088)
- **Responsibility**: The bridge — Kafka events → STOMP → Frontend
- **Kafka Consumer**: All 4 topics
- **STOMP Topics Published**: `/topic/airspace`, `/topic/threats`, `/topic/combat`, `/topic/missions`
- **Why Separate Service**: Decouples streaming concerns from business logic; can scale independently

#### 🛡️ Edge Node Service (8089)
- **Responsibility**: Autonomous border defense node (SAM battery + local radar)
- **Simulates**: Distributed edge computing in military context
- **No Central Dependency**: Can defend independently even if API Gateway is down

---

## 6. REAL-TIME DATA FLOW

### Kafka Topic Architecture

| Topic | Producer | Consumers | Message Rate |
|---|---|---|---|
| `aircraft-telemetry` | Simulation Service | Aircraft Service, WS Gateway | ~600/min (30 aircraft × 20/sec) |
| `radar-detections` | Radar Service | AI Prediction, Combat, WS Gateway | ~200/min |
| `combat-events` | Combat Service | Mission Service, WS Gateway | On-demand |
| `mission-events` | Mission Service | WS Gateway | On-demand |

### Redis Key Design

| Key Pattern | Type | TTL | Purpose |
|---|---|---|---|
| `aircraft:{id}` | Hash | 30s | Full telemetry (lat, lng, speed, alt, fuel, heading) |
| `aircraft:positions` | Set | ∞ | All currently active aircraft IDs |
| `enemy:{id}` | Hash | 30s | Enemy position + threat level |
| `enemy:positions` | Set | ∞ | All active enemy IDs |
| `prediction:{id}` | String (JSON) | 30s | 12-waypoint trajectory array |
| `missions:active` | Set | ∞ | Active mission IDs |
| `mission:{id}` | String (JSON) | 5min | Mission details |

### Why 30s TTL?
> "A 30-second TTL means if any aircraft (friendly or enemy) stops sending telemetry — because it was shot down, lost contact, or the simulation paused — its data automatically disappears from the cache. No cleanup code needed. This mirrors real-world radar 'coast' logic where a track fades if not refreshed."

---

## 7. AI / PREDICTION LOGIC

### Dead-Reckoning Trajectory Prediction
```
For each enemy aircraft with known (lat, lng, speed, heading):
  For t in [5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60] seconds:
    dLat = (speed_km_per_sec × cos(heading_radians) × t) / 111.32
    dLng = (speed_km_per_sec × sin(heading_radians) × t) / (111.32 × cos(lat_radians))
    waypoint[t] = { lat + dLat, lng + dLng }
```
Result: 12 waypoints drawn on map as a dashed red trajectory line.

### Threat Scoring Formula
```
ThreatScore = 0.5 × ThreatLevelScore     (CRITICAL=1.0, HIGH=0.75, MEDIUM=0.5, LOW=0.25)
            + 0.3 × SpeedScore            (speed / 2000 knots, normalized 0-1)
            + 0.2 × ProximityScore        (1 - distance_to_Delhi / max_range, normalized 0-1)
```
Higher score = higher intercept priority = assigned first.

### Is This "Real AI"?
> "No, it's deterministic dead-reckoning with multi-factor weighted scoring — not machine learning. However, this is actually how early air defense systems like SAGE worked. For a production upgrade, I would replace the trajectory model with a Kalman filter and train an LSTM model on historical flight patterns. The service is structured to accept a pluggable prediction algorithm without changing the API contract."

---

## 8. SECURITY DESIGN

### JWT Authentication Flow
1. Client POSTs credentials → Auth Service generates signed JWT (HS256, 24h expiry)
2. Client includes `Authorization: Bearer <token>` on all requests
3. API Gateway intercepts every request, validates JWT signature using shared `JWT_SECRET`
4. Invalid/expired tokens → 401 Unauthorized before reaching any service
5. Valid tokens → Gateway extracts username + role, forwards with `X-User-Id` header

### RBAC Roles
| Role | Permissions |
|---|---|
| COMMANDER | Full access — create missions, trigger intercepts, view all data |
| ANALYST | Read-only — view aircraft, threats, predictions, missions |
| OBSERVER | Map view only — sees aircraft positions, no tactical data |

### Stateless Design
> "No session state is stored server-side. Each JWT is self-contained (username, role, expiry). This means any instance of any service can validate a token independently — critical for horizontal scaling."

### Security Gaps (Honest Answer for Interviews)
- Token revocation: No blacklist (would need Redis-based token revocation list)
- HTTPS: Not configured (would need TLS termination at gateway in production)
- No API rate limiting per user (only global rate limiting at gateway)

---

## 9. RESILIENCE & FAULT TOLERANCE

### Resilience4j Circuit Breaker
**Location**: Combat Service → Mission Service HTTP call

**Configuration**:
- Failure rate threshold: 50% (opens if 3 of last 5 calls fail)
- Wait duration in open state: 10 seconds
- Fallback: Publishes `INTERCEPTION_FAILED` event to Kafka

**Why This Pattern?**
> "If Mission Service goes down, Combat Service would normally hang waiting for HTTP responses, eventually exhausting threads. The circuit breaker short-circuits immediately after detecting the failure rate, preventing cascade failure. The Kafka fallback ensures combat events are not lost — they're recorded even if mission status can't be updated synchronously."

### Kafka Consumer Groups
Each service subscribes to topics with its own **consumer group ID**:
- `aircraft-service-group` subscribes to `aircraft-telemetry`
- `ws-gateway-group` subscribes to `aircraft-telemetry`

Both get EVERY message independently. This is **publish/subscribe fan-out** — one Kafka message triggers multiple independent consumers.

### Redis TTL as Health Signal
30-second TTL means Redis auto-cleans stale data. If Simulation Service crashes, all position data expires in 30 seconds — UI shows no aircraft (correct behavior) rather than showing stale positions.

### Health Checks
All 10 backend services expose Spring Boot Actuator `/actuator/health`. Docker Compose uses this for `condition: service_healthy` dependency management, and the frontend **SYSTEM** tab can probe the API Gateway health endpoint live.

---

## 10. DOCKER & DEPLOYMENT

### Container Count
15 containers total:
- Infrastructure: Zookeeper, Kafka, Redis, PostgreSQL (4)
- Backend Services: Auth, Aircraft, Radar, Simulation, AI, Combat, Mission, WebSocket Gateway, Edge Node, API Gateway (10)
- Frontend: React + Nginx (1)

### Startup Order (Dependency Chain)
```
Zookeeper → Kafka → Redis → PostgreSQL
                    ↓           ↓
           Auth, Aircraft, Radar, Mission (need DB + Kafka)
           Simulation, AI, Combat, WS Gateway, Edge Node (need Kafka + Redis)
                              ↓
                          API Gateway (needs Auth + Aircraft healthy)
                              ↓
                          Frontend (needs API Gateway healthy)
```

### One-Command Startup
```bash
docker-compose up -d
# Wait 60-90 seconds for Java services to initialize
# Then open: http://localhost:5173
```

### Networking
All services share `trinetra-net` (Docker bridge network). Services communicate using container names (e.g., `http://mission-service:8087`) — not localhost. This mimics production Kubernetes service discovery.

---

## 11. INTERVIEW Q&A

### 🔹 SECTION A — PROJECT FUNDAMENTALS

**Q1: Tell me about TRINETRA in 2 minutes.**
> "TRINETRA is a distributed air defense command simulation I built to demonstrate production-grade backend engineering. It tracks 20 friendly aircraft and 10 enemy contacts in real time using a microservices architecture. The system has 10 Spring Boot services (including an autonomous Edge Node) communicating through Apache Kafka for async events and REST for sync calls. An AI prediction engine ranks threats and forecasts enemy trajectories 60 seconds ahead. A React + Leaflet.js C4ISR console displays a live tactical map, Pilot Cockpit HUD, Edge Node veto console, and an interactive Resilience4j circuit breaker monitor. Everything runs in Docker with PostgreSQL, Redis, and Kafka, and the frontend also includes a deterministic 150ms simulation engine for portable offline demos."

---

**Q2: Why did you build this specific project? Why air defense?**
> "Air defense is a domain with genuinely complex requirements that justify every architectural decision. It has high-frequency data (aircraft positions every 75ms), multiple independent subsystems (radar, combat, mission planning, AI), fault tolerance requirements (radar going offline cannot crash the whole system), real-time requirements (commands must reach pilots in milliseconds), and role-based access (commanders vs analysts). Every technology choice — Kafka, Redis, circuit breakers, WebSockets — exists because the domain demands it, not because I wanted to show off tools."

---

**Q3: What problem does TRINETRA solve?**
> "It solves a demonstration problem: how do you show a recruiter/interviewer that you understand distributed systems, not just REST APIs? But more fundamentally, it models real-world challenges: processing high-frequency streaming telemetry without overloading databases, decoupling services so one failure doesn't cascade, pushing real-time updates to a command UI with sub-100ms latency, and making threat assessment intelligent rather than just reactive."

---

**Q4: What was the hardest part of building this?**
> "Three challenges stood out:
> 1. **Kafka consumer group coordination**: Getting multiple services to consume the same topic independently without message duplication required careful consumer group ID management.
> 2. **WebSocket + Kafka bridge**: The WebSocket Gateway needed to convert Kafka's pull-based consumption into STOMP's push model without blocking. I used Spring's Kafka listener with async forwarding.
> 3. **Docker startup ordering**: Java Spring Boot services take 30-40 seconds to initialize. Getting Docker Compose healthchecks to properly sequence 15 containers was surprisingly complex — I had to tune healthcheck intervals and retries carefully."

---

**Q5: What would you do differently if you rebuilt it?**
> "Several things:
> 1. Replace dead-reckoning with a **Kalman filter** for trajectory prediction — far more accurate for aircraft with turning maneuvers
> 2. Add **Kubernetes with Helm charts** instead of plain Docker Compose — enables actual horizontal scaling
> 3. Add a **distributed tracing** system (Jaeger/Zipkin) — currently I have no visibility into how long a radar detection takes end-to-end to reach the frontend
> 4. Implement **token revocation** — currently JWTs cannot be invalidated before expiry
> 5. Use **Avro + Schema Registry** for Kafka messages instead of plain JSON — prevents schema drift as services evolve"

---

### 🔹 SECTION B — MICROSERVICES & ARCHITECTURE

**Q6: Why microservices? Wouldn't a monolith be simpler?**
> "Yes, a monolith would be simpler to build. But microservices were justified here because:
> 1. **Independent scaling**: The radar service might need 5x more compute during a threat surge than mission management
> 2. **Independent deployment**: I can update the AI prediction algorithm without redeploying all services
> 3. **Fault isolation**: If Combat Service crashes, radar detection and telemetry still work
> 4. **Domain alignment**: The architecture maps to real-world physical subsystem separation
> A monolith would be the right choice for an early-stage startup. Microservices make sense when you have clear domain boundaries and operational maturity."

---

**Q7: How do your services communicate?**
> "Two patterns:
> 1. **Asynchronous via Kafka** (preferred): Simulation → Aircraft Service, Radar → AI Prediction, Combat → Mission. Producer doesn't wait for consumer. Used for telemetry, detections, events — anything high-frequency or where decoupling matters.
> 2. **Synchronous via REST**: Combat Service → Mission Service (for immediate mission status update), Frontend → API Gateway → any service (user-initiated actions). Used when the caller needs an immediate response."

---

**Q8: What is the API Gateway doing?**
> "Spring Cloud Gateway serves as the single entry point for all external traffic. It:
> 1. Validates JWT tokens on every request before routing
> 2. Routes requests to the correct downstream service based on path (`/api/auth/**` → Auth Service, `/api/aircraft/**` → Aircraft Service, etc.)
> 3. Provides rate limiting to prevent abuse
> 4. Strips/adds headers (adds `X-User-Id` for downstream services)
> This is the **BFF (Backend for Frontend) pattern** combined with **API Gateway pattern** — the frontend talks to one URL, and the gateway handles service discovery."

---

**Q9: How does service discovery work?**
> "In Docker Compose, services discover each other via container names on the shared `trinetra-net` bridge network. For example, API Gateway uses `http://mission-service:8087` — Docker DNS resolves `mission-service` to the container IP automatically. In production with Kubernetes, I would use Kubernetes Service resources which do the same thing with more resilience."

---

**Q10: Explain your database strategy.**
> "Three-tier strategy:
> 1. **Redis** for hot data — aircraft positions (30s TTL), enemy positions, active mission IDs. Sub-millisecond reads, auto-expiry.
> 2. **PostgreSQL** for cold data — user accounts, aircraft registry, mission history, detection logs. ACID compliance, query flexibility.
> 3. **No shared databases**: Each service has its own PostgreSQL schema (`auth_db`, `aircraft_db`, `radar_db`, `mission_db`). This enforces **database-per-service** pattern — a service can only access its own data, never directly query another service's tables."

---

### 🔹 SECTION C — KAFKA DEEP DIVE

**Q11: Why Kafka over RabbitMQ or ActiveMQ?**
> "Three reasons:
> 1. **Durability and replay**: Kafka retains messages for a configurable time (1 hour in my config). If WebSocket Gateway restarts, it replays missed messages from its last committed offset. RabbitMQ deletes after consumption.
> 2. **Fan-out**: Multiple consumer groups can independently consume the same topic. `aircraft-telemetry` is consumed by both Aircraft Service AND WebSocket Gateway simultaneously.
> 3. **Throughput**: Kafka handles millions of messages/second — RabbitMQ is fine for hundreds of thousands. At 600 aircraft telemetry messages/minute, either would work, but Kafka's architecture scales linearly with partitions."

---

**Q12: What are Kafka consumer groups and why do you use them?**
> "A consumer group is a set of consumers that collectively process messages from a topic. Each message is delivered to exactly ONE consumer within a group, but ALL groups receive ALL messages. I use separate groups per service:
> - `aircraft-service-group` gets every `aircraft-telemetry` message → updates Redis
> - `ws-gateway-group` gets the same messages → pushes to WebSocket clients
> They don't compete. This is the 'competing consumers' pattern within a group (for scaling) and 'pub/sub fan-out' between groups."

---

**Q13: How does Kafka ensure messages aren't lost?**
> "Three mechanisms:
> 1. **Replication**: In production, set `replication-factor: 3` — messages survive 2 broker failures. (In my dev config it's 1 since I have 1 broker.)
> 2. **Consumer offsets**: Kafka tracks each consumer group's offset. Messages are replayed if a consumer crashes before committing its offset.
> 3. **Producer acknowledgments**: `acks=all` ensures the leader + all replicas wrote before producer considers the message sent. I use default `acks=1` in dev for speed."

---

### 🔹 SECTION D — REDIS DEEP DIVE

**Q14: Why Redis for aircraft positions instead of a database?**
> "Aircraft positions update every 75ms. With 30 aircraft, that's 400 Redis writes/second. Redis handles millions of operations/second. PostgreSQL's fsync overhead would make 400 writes/second expensive. More importantly, positions older than 30 seconds are meaningless — I don't need to archive them. Redis TTL is perfect: data auto-expires, no cleanup jobs needed."

---

**Q15: Explain your Redis key design.**
> "I use a hierarchical key structure:
> - `aircraft:{id}` → Hash (multiple fields in one key: lat, lng, speed, altitude, heading, fuel)
> - `aircraft:positions` → Set (all active aircraft IDs — lets me do `SMEMBERS aircraft:positions` to get all IDs, then pipeline `HGETALL aircraft:{id}` for each)
> - `prediction:{id}` → String (JSON array of waypoints — simple, since I always read/write the whole trajectory)
> I avoided JSON blobs for aircraft data because Hash fields allow updating individual telemetry values without deserializing the whole object."

---

### 🔹 SECTION E — REAL-TIME & WEBSOCKET

**Q16: How does real-time push work end-to-end?**
> "Pipeline:
> 1. Simulation Service updates aircraft position → publishes to Kafka `aircraft-telemetry`
> 2. WebSocket Gateway Kafka listener receives the message (within milliseconds)
> 3. Gateway calls `messagingTemplate.convertAndSend('/topic/airspace', telemetryJson)`
> 4. Spring WebSocket pushes to all subscribed frontend clients via STOMP
> 5. React `useEffect` hook processes the STOMP frame, updates Zustand store
> 6. Leaflet marker moves to new coordinates
> Total latency: typically 20-50ms from simulation tick to map update."

---

**Q17: Why STOMP over plain WebSocket?**
> "Raw WebSocket is just a bidirectional pipe — no structure. STOMP adds:
> - **Topics/subscriptions**: Frontend subscribes to `/topic/airspace` — only gets airspace updates, not combat events
> - **Message headers**: Destination, content-type, etc.
> - **Spring integration**: `@MessageMapping` and `SimpMessagingTemplate` are native Spring WebSocket constructs
> Alternative: Socket.io (needs Node.js), SSE (one-way only, no server-to-server messaging)."

---

### 🔹 SECTION F — SECURITY

**Q18: Explain your JWT implementation.**
> "Auth Service generates a JWT with:
> - **Header**: `{alg: HS256, typ: JWT}`
> - **Payload**: `{sub: username, role: COMMANDER, iat: issued_at, exp: now + 86400000ms}`
> - **Signature**: HMAC-SHA256 of header.payload using JWT_SECRET
> API Gateway validates signature using the same shared secret. If valid, it extracts claims and forwards the request. If the secret doesn't match or token is expired, it returns 401. No database lookup needed — validation is pure computation."

---

**Q19: What is RBAC and how did you implement it?**
> "Role-Based Access Control — different users get different permissions based on their role. I implemented it with Spring Security's `@PreAuthorize` annotation:
> - `@PreAuthorize('hasRole(\"COMMANDER\")')` on mission assignment endpoints
> - `@PreAuthorize('hasAnyRole(\"COMMANDER\", \"ANALYST\")')` on threat endpoints
> - No annotation (public) on auth endpoints
> The role is stored in the JWT, extracted by the gateway, and forwarded as a header. Spring Security reads it from the `SecurityContext` populated from the token."

---

### 🔹 SECTION G — RESILIENCE

**Q20: Explain the circuit breaker pattern.**
> "Without a circuit breaker: if Mission Service is down, Combat Service makes HTTP calls that hang for 30 seconds (default timeout), consuming threads. With 100 concurrent combat events, that's 100 hung threads — service exhaustion.
> With Resilience4j circuit breaker:
> 1. **Closed state** (normal): All calls go through
> 2. **Open state** (fault detected): After 50% failure rate over 5 calls, circuit opens — all subsequent calls immediately fail without attempting the network call
> 3. **Half-open state** (recovery): After 10 seconds, allows 1 test call. If successful, closes circuit.
> 4. **Fallback**: Publishes `INTERCEPTION_FAILED` to Kafka — Combat Service doesn't hang, Mission Service can catch up later via Kafka replay."

---

### 🔹 SECTION H — FRONTEND

**Q21: Why React + Vite instead of Next.js?**
> "This is a single-page tactical dashboard — no SEO requirement, no server-side rendering needed. Vite gives faster HMR (Hot Module Replacement) than Create React App, simpler config than Next.js, and smaller bundle. Next.js overhead isn't justified for a SPA that's served behind an authenticated login."

---

**Q22: How does state management work?**
> "I use **Zustand** (lightweight) over Redux (heavy). Telemetry updates (either from STOMP in `LIVE` mode or the 150ms engine in `SIM` mode) update normalized Zustand stores directly:
> - `aircraftStore`: `Map<string, Aircraft>` keyed by `aircraftId` with explicit field merges
> - `enemyStore`: `Map<string, EnemyAircraft>` + dead-reckoning trajectory predictions
> - `missionStore`: active tactical directives
> - `systemStore`: `simulation` vs `live` transport mode, gateway health status, and Resilience4j 5-call sliding window state (`CLOSED` / `OPEN` / `HALF_OPEN`)
> React components subscribe selectively to slices so high-frequency ticks stay smooth."

---

**Q23: How does the tactical map work?**
> "Leaflet.js renders free OpenStreetMap tiles styled with a dark C4ISR CSS filter (`.trinetra-dark-tiles` — avoiding paid/API-key-gated tile providers). On top of it:
> - Rotated SVG markers for friendly aircraft, drones, naval strike groups, and SAM launchers
> - Crimson directional markers for hostile tracks + amber dashed AI trajectory polylines
> - Green dashed `L.circle` radar coverage rings and dynamic SAM engagement zones
> - Click handlers open the **Aircraft Info Panel**, **Open Cockpit HUD** (canvas radar scope + haversine/bearing math + GCAS alerts), or **Assign Intercept** dispatch."

---

**Q23b: How does your frontend support both portable browser demos and live microservices?**
> "I built a dual-mode transport layer controlled by `useSystemStore` (`SIM` vs `LIVE` mode toggle in the TopBar and System tab). In `LIVE` mode, `apiService.ts` attaches JWT Bearer tokens via an Axios interceptor to Spring Cloud Gateway (`:8080`) and `websocketService.ts` connects over `SockJS + STOMP` (`:8088`) to `/topic/airspace`, `/topic/threats`, `/topic/combat`, and `/topic/missions`. In `SIM` mode, it runs a deterministic 150ms browser physics & combat loop so the entire C4ISR console can be demonstrated cleanly on any machine without needing 15 Docker containers running."

---

**Q23c: How did you test and document the engineering decisions?**
> "Two layers:
> 1. **Automated Tests & CI**: I extracted pure geospatial and AI scoring math (`haversineKm`, `bearingDeg`, `computeAiThreatScore`, `predictTrajectory`) into `utils/tacticalMath.ts` and wrote **Vitest** unit tests covering geospatial accuracy, threat ranking, store telemetry updates, and the Resilience4j 5-call sliding-window circuit breaker state machine (`npm test`, 7/7 passing). A GitHub Actions workflow (`.github/workflows/ci.yml`) runs `npm test`, `tsc && vite build`, and `mvn test-compile`.
> 2. **Architecture Decision Records (ADRs)**: In `docs/ARCHITECTURE.md`, I documented the exact tradeoffs — Redis 30s TTL vs PostgreSQL polling, Kafka fan-out vs point-to-point REST, and Edge Node 3-second veto autonomy."

---

### 🔹 SECTION I — SYSTEM DESIGN QUESTIONS

**Q24: How would you scale TRINETRA to handle 10,000 aircraft?**
> "Four scaling axes:
> 1. **Kafka partitions**: Increase `aircraft-telemetry` to 10 partitions, run 10 instances of each consumer service. Each partition handles 1,000 aircraft.
> 2. **Redis Cluster**: Shard position data across 6 Redis nodes (3 primary + 3 replica). Redis Cluster handles millions of ops/sec.
> 3. **Kubernetes HPA**: Auto-scale Simulation Service pods based on CPU. Each pod handles a slice of aircraft.
> 4. **WebSocket Gateway**: Use Redis Pub/Sub to broadcast messages across multiple WS Gateway instances. Frontend can connect to any instance."

---

**Q25: Where is the single point of failure in your current design?**
> "Kafka is the biggest risk. With a single broker, Kafka failure stops all event streaming. In production: 3 Kafka brokers with replication-factor=3. Zookeeper is also a SPOF — modern Kafka (2.8+) uses **KRaft mode** (Kafka Raft) which eliminates Zookeeper entirely. My other SPOFs: single Redis instance (fix: Redis Sentinel or Cluster), single API Gateway (fix: load balancer + multiple gateway instances)."

---

**Q26: How would you add distributed tracing?**
> "Add **OpenTelemetry** instrumentation to each Spring Boot service with the `spring-boot-starter-actuator` + `micrometer-tracing` + `zipkin` exporters. Each request gets a `traceId` header that propagates through Kafka message headers and HTTP calls. I could then see in **Jaeger UI**: 'This radar detection took 3ms in Radar Service, 12ms in Kafka, 5ms in AI Service, 2ms in WS Gateway, 1ms WebSocket push — total: 23ms end-to-end.'"

---

### 🔹 SECTION J — BEHAVIORAL / "WHY" QUESTIONS

**Q27: What does TRINETRA show about you as an engineer?**
> "It shows I can:
> 1. **Think in systems, not components** — I designed 10 backend services with clear contracts and failure modes
> 2. **Choose tools for the right reasons** — Kafka for durability not buzz, Redis for TTL semantics not just speed
> 3. **Handle complexity** — Docker Compose orchestration of 15 containers with health dependencies, plus CI and ADRs
> 4. **Think about failure** — Resilience4j circuit breakers, TTL-based stale data expiry, Edge Node autonomy, consumer group isolation
> 5. **Ship a clean operator UI** — a C4ISR tactical console with live AI ranking, Cockpit HUD, Edge Veto controls, and interactive resilience monitoring"

---

**Q28: How long did this take to build?**
> "Approximately [X weeks]. The toughest parts were the Kafka consumer group setup (got message duplication initially before I understood consumer group semantics) and the Docker health check dependency chain (services would start before their dependencies were ready without proper `condition: service_healthy`)."

---

**Q29: Did you work on this alone?**
> "Yes, this was a solo project. I designed the entire architecture, chose each technology, implemented all services, and wrote the Docker orchestration. The only external code is the libraries and frameworks used."

---

**Q30: What's next for TRINETRA?**
> "I have several planned enhancements:
> 1. **Kalman Filter** for trajectory prediction (replacing dead-reckoning)
> 2. **Kubernetes Helm charts** for proper cloud deployment
> 3. **OpenTelemetry + Jaeger** for distributed tracing
> 4. **Grafana + Prometheus** dashboards for service metrics
> 5. **TLS/mTLS** between services for production security
> 6. **Scenario scripting** — define attack patterns via JSON config rather than random simulation"

---

## 12. KEY NUMBERS TO MEMORIZE

| Metric | Value |
|---|---|
| Total microservices | 10 backend + 1 frontend = 11 |
| Total Docker containers | 15 |
| Kafka topics | 4 |
| Backend simulation tick rate | 75ms (13.3 Hz) |
| Browser simulator tick rate | 150ms |
| Radar scan rate | 100ms (10 Hz) |
| Edge Node scan rate | 500ms (2 Hz) |
| Edge Node human veto window | 3 seconds |
| Frontend unit tests | 7 tests across 2 Vitest suites |
| Friendly aircraft | 20 |
| Enemy contacts | 10 |
| Trajectory waypoints | 12 (every 5s up to 60s) |
| Redis TTL for positions | 30 seconds |
| Circuit breaker threshold | 50% failure rate over 5 calls |
| Circuit breaker wait | 10 seconds |
| JWT expiry | 24 hours |
| Kafka message retention | 1 hour |
| Kafka Zookeeper port | 2181 |
| Kafka broker port | 9092 |
| Redis port | 6379 |
| PostgreSQL port | 5432 |
| API Gateway port | 8080 |
| Frontend port | 5173 |
| WebSocket Gateway port | 8088 |

---

## FINAL TIPS FOR INTERVIEW

### 3-Minute Live Demo Script (During Interview)
1. **Sign In (5s):** Open `http://localhost:5173` and click **`Quick Demo Access (Commander)`**.
2. **Tactical Map + `INTEL/AI` Tab (45s):** Point out moving friendly/hostile tracks, AI trajectory lines, and the live **Priority Queue** showing `0.50*Threat + 0.30*Velocity + 0.20*ADIZ Proximity` scoring.
3. **Cockpit HUD (30s):** Click any friendly aircraft → **`OPEN COCKPIT HUD`** to show live haversine distance/bearing math, canvas radar sweep, and avionics telemetry.
4. **`EDGE` Tab (30s):** Explain autonomous border defense (`BORDER-NORTH-01`), SAM salvo calculation, and click **`VETO`** during a 3-second intercept countdown to show human-in-the-loop safety.
5. **`SYSTEM` Tab (40s):** Show the 10-service mesh, toggle **`MODE: SIM` / `LIVE`** (explaining Axios JWT + STOMP/SockJS integration), and click **`INJECT FAIL`** 3 times to trip the Resilience4j circuit breaker to **`OPEN`** — then switch to **`EVENTS`** to show the `INTERCEPTION_FAILED` fallback event.
6. **Terminal Proof (15s):** Run `cd frontend && npm test` to show all 7 Vitest unit tests passing.

---

### Dos ✅
- **Open with the demo**: If you can screen-share and show the live tactical map with moving aircraft — do it in the first 30 seconds
- **Lead with the "why"**: Before explaining what you built, explain WHY — the problem it solves and what it demonstrates
- **Use numbers**: "75ms tick engine", "30-second TTL", "12 trajectory waypoints" — specificity signals real ownership
- **Acknowledge trade-offs**: "I chose Kafka over RabbitMQ because X, but RabbitMQ would have been fine for Y"
- **Show failure mode awareness**: Mention circuit breakers, TTL expiry, SPOF analysis — this signals senior thinking

### Don'ts ❌
- Don't start explaining service names without architecture context first
- Don't claim "production-ready" without caveats (no TLS, no token revocation, single Kafka broker)
- Don't memorize scripts — understand the reasoning; interviewers will ask follow-ups

### The Magic Sentence
When asked "what's impressive about this project?":
> "What I'm most proud of is not any single technology — it's that every technology choice has a specific, defensible reason. Kafka isn't there to impress, it's there because multiple services need to consume the same events independently. Redis isn't there to be trendy, it's there because 400 writes/second with 30-second TTLs is exactly what it's designed for. That's the kind of thinking I try to bring to every engineering decision."

---

*Built with Spring Boot 3.2 · React 18 · Leaflet.js · Apache Kafka · Redis · PostgreSQL · Docker*
*TRINETRA — तीन नेत्र — The Three Eyes that Never Close*
