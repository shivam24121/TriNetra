package com.trinetra.simulation.engine;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.trinetra.simulation.kafka.AircraftTelemetryProducer;
import com.trinetra.simulation.model.SimAircraft;
import com.trinetra.simulation.model.SimEnemy;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import jakarta.annotation.PostConstruct;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.TimeUnit;

/**
 * Core simulation engine.
 *
 * Runs at 75ms tick rate (configurable).
 * Maintains in-memory state for all aircraft and enemies.
 * Publishes telemetry to Kafka.
 * Updates positions in Redis.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class SimulationEngine {

    private final MovementCalculator movementCalculator;
    private final AircraftTelemetryProducer telemetryProducer;
    private final StringRedisTemplate redisTemplate;
    private final ObjectMapper objectMapper;

    private final Map<UUID, SimAircraft> friendlyAircraft = new ConcurrentHashMap<>();
    private final Map<UUID, SimEnemy> enemies = new ConcurrentHashMap<>();
    private final Random random = new Random();

    @Value("${simulation.friendly-count:20}")
    private int friendlyCount;

    @Value("${simulation.enemy-count:10}")
    private int enemyCount;

    @Value("${simulation.tick-ms:75}")
    private long tickMs;

    private long lastTickTime = System.currentTimeMillis();

    // ─── Airspace boundaries (India + surrounding) ─────────────────────────────
    private static final double BASE_LAT = 20.5937;
    private static final double BASE_LNG = 78.9629;

    @PostConstruct
    public void initialize() {
        log.info("Initializing simulation engine with {} friendly and {} enemy aircraft",
                friendlyCount, enemyCount);
        seedFriendlyAircraft();
        seedEnemyAircraft();
    }

    /**
     * Main simulation tick - runs every 75ms.
     * Moves all aircraft, updates Redis, publishes Kafka events.
     */
    @Scheduled(fixedDelayString = "${simulation.tick-ms:75}")
    public void tick() {
        long now = System.currentTimeMillis();
        double deltaTimeSec = (now - lastTickTime) / 1000.0;
        lastTickTime = now;

        // Move friendly aircraft
        friendlyAircraft.values().parallelStream().forEach(aircraft -> {
            movementCalculator.move(aircraft, deltaTimeSec);
            telemetryProducer.publishTelemetry(aircraft);
            cacheAircraftPosition(aircraft);
        });

        // Move enemies
        enemies.values().parallelStream().forEach(enemy -> {
            movementCalculator.move(enemy, deltaTimeSec);
            cacheEnemyPosition(enemy);
        });

        log.trace("Simulation tick: {} friendly, {} enemies, dt={}s",
                friendlyAircraft.size(), enemies.size(), deltaTimeSec);
    }

    private void seedFriendlyAircraft() {
        String[] callSigns = {
            "VAJRA-01","VAJRA-02","AGNI-01","AGNI-02","AGNI-03",
            "TEJAS-01","TEJAS-02","TEJAS-03","HAWK-01","HAWK-02",
            "SUKHOI-01","SUKHOI-02","MIGS-01","MIGS-02","DRDO-01",
            "AWACS-01","RAPTOR-01","STRIKE-01","STRIKE-02","ESCORT-01"
        };
        String[] types = {"FIGHTER","INTERCEPTOR","BOMBER","DRONE","AWACS"};

        for (int i = 0; i < Math.min(friendlyCount, callSigns.length); i++) {
            UUID id = UUID.randomUUID();
            SimAircraft aircraft = SimAircraft.builder()
                    .id(id)
                    .callSign(callSigns[i])
                    .type(types[i % types.length])
                    .status("PATROLLING")
                    .latitude(BASE_LAT + (random.nextDouble() - 0.5) * 12)
                    .longitude(BASE_LNG + (random.nextDouble() - 0.5) * 12)
                    .altitude(20000 + random.nextDouble() * 30000)
                    .speed(300 + random.nextDouble() * 400)
                    .heading(random.nextDouble() * 360)
                    .fuelLevel(70 + random.nextDouble() * 30)
                    .build();
            friendlyAircraft.put(id, aircraft);
        }
        log.info("Seeded {} friendly aircraft in simulation", friendlyAircraft.size());
    }

    private void seedEnemyAircraft() {
        String[] types = {"ENEMY_FIGHTER","ENEMY_DRONE","ENEMY_MISSILE","UNKNOWN_OBJECT"};
        String[] threats = {"LOW","MEDIUM","HIGH","CRITICAL"};

        for (int i = 0; i < enemyCount; i++) {
            UUID id = UUID.randomUUID();
            SimEnemy enemy = SimEnemy.builder()
                    .id(id)
                    .type(types[random.nextInt(types.length)])
                    .latitude(15 + random.nextDouble() * 20)
                    .longitude(68 + random.nextDouble() * 29)
                    .altitude(5000 + random.nextDouble() * 45000)
                    .speed(200 + random.nextDouble() * 1000)
                    .heading(random.nextDouble() * 360)
                    .threatLevel(threats[random.nextInt(threats.length)])
                    .active(true)
                    .build();
            enemies.put(id, enemy);
        }
        log.info("Seeded {} enemy aircraft in simulation", enemies.size());
    }

    private void cacheAircraftPosition(SimAircraft a) {
        String key = "aircraft:" + a.getId();
        try {
            redisTemplate.opsForHash().putAll(key, Map.of(
                    "id", a.getId().toString(),
                    "callSign", a.getCallSign(),
                    "lat", String.valueOf(a.getLatitude()),
                    "lng", String.valueOf(a.getLongitude()),
                    "speed", String.valueOf(a.getSpeed()),
                    "altitude", String.valueOf(a.getAltitude()),
                    "heading", String.valueOf(a.getHeading()),
                    "fuel", String.valueOf(a.getFuelLevel()),
                    "status", a.getStatus(),
                    "type", a.getType()
            ));
            redisTemplate.expire(key, 30, TimeUnit.SECONDS);
            redisTemplate.opsForSet().add("aircraft:positions", a.getId().toString());
        } catch (Exception e) {
            log.warn("Failed to cache aircraft {}: {}", a.getId(), e.getMessage());
        }
    }

    private void cacheEnemyPosition(SimEnemy e) {
        String key = "enemy:" + e.getId();
        try {
            redisTemplate.opsForHash().putAll(key, Map.of(
                    "id", e.getId().toString(),
                    "type", e.getType(),
                    "lat", String.valueOf(e.getLatitude()),
                    "lng", String.valueOf(e.getLongitude()),
                    "speed", String.valueOf(e.getSpeed()),
                    "heading", String.valueOf(e.getHeading()),
                    "altitude", String.valueOf(e.getAltitude()),
                    "threat", e.getThreatLevel(),
                    "active", String.valueOf(e.isActive())
            ));
            redisTemplate.expire(key, 30, TimeUnit.SECONDS);
            redisTemplate.opsForSet().add("enemy:positions", e.getId().toString());
        } catch (Exception ex) {
            log.warn("Failed to cache enemy {}: {}", e.getId(), ex.getMessage());
        }
    }

    public int getFriendlyCount() { return friendlyAircraft.size(); }
    public int getEnemyCount() { return enemies.size(); }
}
