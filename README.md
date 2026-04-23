<<<<<<< HEAD
# ⚡ TRINETRA – AI Powered Distributed Real-Time Airspace Surveillance & Fighter Command Platform

```
████████╗██████╗ ██╗███╗   ██╗███████╗████████╗██████╗  █████╗
╚══██╔══╝██╔══██╗██║████╗  ██║██╔════╝╚══██╔══╝██╔══██╗██╔══██╗
   ██║   ██████╔╝██║██╔██╗ ██║█████╗     ██║   ██████╔╝███████║
   ██║   ██╔══██╗██║██║╚██╗██║██╔══╝     ██║   ██╔══██╗██╔══██║
   ██║   ██║  ██║██║██║ ╚████║███████╗   ██║   ██║  ██║██║  ██║
   ╚═╝   ╚═╝  ╚═╝╚═╝╚═╝  ╚═══╝╚══════╝   ╚═╝   ╚═╝  ╚═╝╚═╝  ╚═╝
```

> A production-grade distributed air defense command simulation demonstrating real-time streaming, microservices architecture, AI trajectory prediction, and WebSocket push coordination.

---

## 🏗️ Architecture Overview

```
Frontend (React + Leaflet.js)
       │ WebSocket (STOMP)  │ REST (JWT)
       ▼                    ▼
  API Gateway (Spring Cloud Gateway :8080)
       │
  ┌────┴──────────────────────────────────────────┐
  │    │             │            │          │     │
Auth Aircraft    Radar      Mission    Combat  Simulation
:8081  :8082     :8083      :8087     :8086    :8084
  │     │           │            │          │
  └─────┴───────────┴────────────┴──────────┘
                    │
          ┌─────────┼──────────┐
          ▼         ▼          ▼
        Kafka     Redis    PostgreSQL
     (streaming) (cache)  (persistent)
          │         │
          └────┬────┘
               ▼
      WebSocket Gateway
           :8088
      STOMP → Frontend
```

---

## 🧩 Microservices

| Service               | Port | Stack          | Responsibilities |
|-----------------------|------|----------------|-----------------|
| **API Gateway**       | 8080 | Spring Cloud   | JWT auth, routing, rate limiting |
| **Auth Service**      | 8081 | Spring Boot    | JWT tokens, RBAC |
| **Aircraft Service**  | 8082 | Spring Boot    | Friendly aircraft CRUD + Redis cache |
| **Radar Service**     | 8083 | Spring Boot    | Enemy detection, Kafka publish |
| **Simulation Service**| 8084 | Spring Boot    | 75ms tick engine, movement physics |
| **AI Prediction**     | 8085 | Spring Boot    | Trajectory prediction, threat ranking |
| **Combat Service**    | 8086 | Spring Boot    | Intercept simulation, circuit breaker |
| **Mission Service**   | 8087 | Spring Boot    | Mission CRUD, lifecycle tracking |
| **WebSocket Gateway** | 8088 | Spring WS      | Kafka→STOMP bridge, real-time push |
| **Frontend**          | 5173 | React/Vite     | Tactical map command UI |

---

## 🚀 Quick Start (Docker)

### Prerequisites
- Docker Desktop 4.x+

### 1. Clone and configure

```bash
cd "d:\new Storage\TRINETRA"
cp .env.example .env
```


### 2. Start the full stack

```bash
docker-compose up -d
```

Wait ~60-90 seconds for all services to start (Java services take time to initialize).

### 3. Access the platform

Open your browser: **http://localhost:5173**

### 4. Register and login

```
POST http://localhost:8080/api/auth/register
{
  "username": "commander1",
  "password": "secure123",
  "role": "COMMANDER"
}
```

Or use the registration form in the browser.

---

## 🏃 Local Development (Without Docker)

### Prerequisites
- Java 17 JDK
- Maven 3.8+
- Node.js 18+
- Docker (for Redis, Kafka, PostgreSQL)

### 1. Start infrastructure only

```bash
docker-compose up -d zookeeper kafka redis postgres
```

### 2. Run backend services

In separate terminals, from each service directory:

```bash
# Auth Service
cd services/auth-service
mvn spring-boot:run

# Aircraft Service
cd services/aircraft-service
mvn spring-boot:run

# Radar Service
cd services/radar-service
mvn spring-boot:run

# Simulation Service
cd services/simulation-service
mvn spring-boot:run

# AI Prediction Service
cd services/ai-prediction-service
mvn spring-boot:run

# Combat Service
cd services/combat-service
mvn spring-boot:run

# Mission Service
cd services/mission-service
mvn spring-boot:run

# WebSocket Gateway
cd services/websocket-gateway
mvn spring-boot:run

# API Gateway (start last)
cd services/api-gateway
mvn spring-boot:run
```

### 3. Run the frontend

```bash
cd frontend
cp .env.example .env

npm install
npm run dev
```

Open: **http://localhost:5173**

---

## 🗺️ What You'll See

1. **Login page** with military aesthetic (register first)
2. **Tactical OpenStreetMap map** centered on Indian airspace
3. **Blue aircraft icons** moving every 75ms (20 friendly aircraft)
4. **Red enemy icons** appearing from radar detection (10+ enemies)
5. **Green dashed radar coverage circles** around command centers
6. **Red dashed trajectory lines** showing AI-predicted enemy paths
7. **Right panel** showing:
   - ⚠️ CRITICAL/HIGH threat alerts
   - Mission status (auto-assigned intercept missions)
   - Real-time event log (missile launches, combat results)
8. **Top bar** with live counts: friendly aircraft, enemy contacts, active missions
9. **Click any aircraft** to see detailed telemetry panel (speed, fuel, altitude, heading)

---

## 🌊 Real-Time Data Flow

```
Simulation Service (75ms tick)
  → aircraft-telemetry (Kafka)
    → Aircraft Service (Redis update)
    → WebSocket Gateway (Kafka consumer)
      → /topic/airspace (STOMP)
        → React frontend (Mapbox marker update)

Radar Service (100ms scan)
  → radar-detections (Kafka)
    → AI Prediction Service (trajectory compute → Redis)
    → WebSocket Gateway
      → /topic/threats (STOMP)
        → React frontend (enemy update + prediction line)

Combat Event
  → combat-events (Kafka)
    → Mission Service (status update)
    → WebSocket Gateway
      → /topic/combat + /topic/missions (STOMP)
        → React frontend (event log + mission panel)
```

---

## 📊 Redis Key Structure

| Key                  | Type  | TTL  | Contents |
|----------------------|-------|------|----------|
| `aircraft:{id}`      | Hash  | 30s  | Full telemetry |
| `aircraft:positions` | Set   | ∞    | All active aircraft IDs |
| `enemy:{id}`         | Hash  | 30s  | Enemy position + threat |
| `enemy:positions`    | Set   | ∞    | All active enemy IDs |
| `prediction:{id}`    | String| 30s  | JSON trajectory path |
| `missions:active`    | Set   | ∞    | Active mission IDs |
| `mission:{id}`       | String| 5m   | Mission JSON |

---

## 📬 Kafka Topics

| Topic               | Producer           | Key           | Consumers |
|---------------------|--------------------|---------------|-----------|
| aircraft-telemetry  | Simulation Service | aircraftId    | Aircraft Service, WS Gateway |
| radar-detections    | Radar Service      | enemyId       | AI Prediction, Combat, WS Gateway |
| combat-events       | Combat Service     | eventType     | Mission Service, WS Gateway |
| mission-events      | Mission Service    | missionId     | WS Gateway |

---

## 🔌 API Reference

### Auth
```
POST /api/auth/register  { username, password, role }
POST /api/auth/login     { username, password }
```

### Aircraft
```
GET  /api/aircraft                → All aircraft (DB)
GET  /api/aircraft/positions/live → Live positions (Redis)
GET  /api/aircraft/{id}           → Single aircraft
```

### Missions
```
GET  /api/missions          → All missions
GET  /api/missions/active   → Active missions
POST /api/missions/assign?aircraftId=&enemyId=&missionType=
```

### Combat
```
POST /api/combat/intercept?aircraftId=&enemyId=
```

### AI Predictions
```
GET /api/predictions/threats         → Prioritized threats
GET /api/predictions/trajectory/{id} → Enemy trajectory path
```

### Simulation
```
GET /api/simulation/status → Engine status + counts
```

All endpoints (except /api/auth/**) require `Authorization: Bearer <token>`.

---

## 🧠 AI Threat Prediction

The AI Prediction Service uses **dead-reckoning with weighted threat scoring**:

**Trajectory Prediction:**
```
For t in [5s, 10s, 15s, ... 60s]:
  dLat = speed * cos(heading) * t / 111.32km
  dLng = speed * sin(heading) * t / (111.32 * cos(lat))
  → 12 waypoints per enemy
```

**Threat Prioritization Score:**
```
Score = 0.5 × threatLevelScore
      + 0.3 × speedScore (normalized to 2000 kts)
      + 0.2 × proximityScore (distance to New Delhi base)
```

Higher score = higher intercept priority.

---

## 🛡️ Resilience

- **Resilience4j circuit breaker**: Combat Service → Mission Service
  - Opens after 50% failure rate over 5 calls
  - 10 second wait in open state
  - Falls back to publishing `INTERCEPTION_FAILED` event

- **Kafka consumer groups**: Each service has isolated groups
- **Redis TTL**: All positional data expires within 30s (auto-clean)
- **Spring Security**: JWT tokens, stateless sessions, RBAC

---

## 🐳 Docker Commands

```bash
# Start all
docker-compose up -d

# View logs for a specific service
docker-compose logs -f simulation-service

# Check all services health
docker-compose ps

# Stop everything
docker-compose down

# Rebuild a service after code change
docker-compose build simulation-service
docker-compose up -d simulation-service

# View Kafka topics
docker exec trinetra-kafka kafka-topics --bootstrap-server localhost:9092 --list

# Monitor Redis
docker exec trinetra-redis redis-cli monitor
```

---

## 📁 Project Structure

```
TRINETRA/
├── docker-compose.yml
├── .env.example
├── README.md
├── postgres/
│   └── init.sql
├── services/
│   ├── api-gateway/
│   ├── auth-service/
│   ├── aircraft-service/
│   ├── radar-service/
│   ├── simulation-service/
│   ├── ai-prediction-service/
│   ├── combat-service/
│   ├── mission-service/
│   └── websocket-gateway/
└── frontend/
    ├── src/
    │   ├── components/
    │   ├── services/
    │   ├── store/
    │   └── types/
    └── Dockerfile
```

---

## 🔧 Configuration

All configuration is driven by environment variables. See `.env.example` for full list.

| Variable               | Default                    | Description |
|------------------------|----------------------------|-------------|

| JWT_SECRET             | trinetra-super-secret-...  | JWT signing secret |
| POSTGRES_USER          | trinetra                   | Database user |
| POSTGRES_PASSWORD      | trinetra123                | Database password |
| SIMULATION_FRIENDLY_COUNT | 20                      | Friendly aircraft count |
| SIMULATION_ENEMY_COUNT | 10                         | Enemy aircraft count |
| SIMULATION_TICK_MS     | 75                         | Simulation tick interval |

---

## 🎖️ OPERATION TRINETRA — CLASSIFIED
*Built with Spring Boot 3.2 · React 18 · Leaflet.js · Apache Kafka · Redis · PostgreSQL*
=======
[![Review Assignment Due Date](https://classroom.github.com/assets/deadline-readme-button-22041afd0340ce965d47ae6ef1cefeee28c7c493a6346c4f15d667ab976d596c.svg)](https://classroom.github.com/a/-Mfgd9AF)
>>>>>>> d8b99f2e03f68f330d495bb00605efb766a6741a
