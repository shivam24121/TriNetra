-- ═══════════════════════════════════════════════════════════════
-- TRINETRA – PostgreSQL Database Initialization
-- Creates separate databases for each microservice
-- ═══════════════════════════════════════════════════════════════

-- Auth Service Database
CREATE DATABASE auth_db;
GRANT ALL PRIVILEGES ON DATABASE auth_db TO trinetra;

-- Aircraft Service Database
CREATE DATABASE aircraft_db;
GRANT ALL PRIVILEGES ON DATABASE aircraft_db TO trinetra;

-- Radar Service Database
CREATE DATABASE radar_db;
GRANT ALL PRIVILEGES ON DATABASE radar_db TO trinetra;

-- Mission Service Database
CREATE DATABASE mission_db;
GRANT ALL PRIVILEGES ON DATABASE mission_db TO trinetra;

-- Combat Service Database (for event logs)
CREATE DATABASE combat_db;
GRANT ALL PRIVILEGES ON DATABASE combat_db TO trinetra;
