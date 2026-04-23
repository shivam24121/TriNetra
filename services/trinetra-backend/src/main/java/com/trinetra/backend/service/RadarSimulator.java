package com.trinetra.backend.service;

import com.trinetra.backend.entity.EnemyAircraft;
import com.trinetra.backend.entity.EnemyType;
import com.trinetra.backend.entity.ThreatLevel;
import com.trinetra.backend.event.RadarDetectionEvent;
import com.trinetra.backend.kafka.RadarDetectionProducer;
import com.trinetra.backend.repository.EnemyRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.List;
import java.util.Random;
import java.util.concurrent.TimeUnit;

/**
 * Radar simulator:
 * - Spawns new enemy aircraft on a schedule.
 * - Publishes radar-detections events to Kafka.
 * - Caches enemy positions in Redis.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class RadarSimulator {

    private final EnemyRepository enemyRepository;
    private final RadarDetectionProducer producer;
    private final StringRedisTemplate redisTemplate;

    private final Random random = new Random();

    // Airspace boundaries (India + surrounding hostile border)
    private static final double MIN_LAT = 15.0;
    private static final double MAX_LAT = 35.0;
    private static final double MIN_LNG = 68.0;
    private static final double MAX_LNG = 97.0;

    @Value("${simulation.enemy-count:10}")
    private int maxEnemies;

    /**
     * Periodically spawn new enemy aircraft if under threshold.
     */
    @Scheduled(fixedDelayString = "${simulation.spawn-interval-ms:5000}")
    public void spawnEnemies() {
        long activeCount = enemyRepository.countByActiveTrue();
        if (activeCount >= maxEnemies) return;

        EnemyAircraft enemy = generateRandomEnemy();
        enemyRepository.save(enemy);
        log.info("Spawned new enemy: id={}, type={}, threat={}", enemy.getId(), enemy.getType(), enemy.getThreatLevel());
    }

    /**
     * Broadcast all active enemies to Kafka radar-detections topic.
     * Runs at 100ms interval.
     */
    @Scheduled(fixedDelayString = "${simulation.radar-scan-ms:100}")
    public void radarScan() {
        List<EnemyAircraft> enemies = enemyRepository.findByActiveTrue();
        for (EnemyAircraft enemy : enemies) {
            RadarDetectionEvent event = toEvent(enemy);
            producer.publishDetection(event);
            cacheEnemyPosition(enemy);
        }
    }

    private EnemyAircraft generateRandomEnemy() {
        EnemyType[] types = EnemyType.values();
        ThreatLevel[] threats = ThreatLevel.values();

        return EnemyAircraft.builder()
                .type(types[random.nextInt(types.length)])
                .speed(200 + random.nextDouble() * 1200)
                .direction(random.nextDouble() * 360)
                .latitude(MIN_LAT + random.nextDouble() * (MAX_LAT - MIN_LAT))
                .longitude(MIN_LNG + random.nextDouble() * (MAX_LNG - MIN_LNG))
                .altitude(5000 + random.nextDouble() * 45000)
                .threatLevel(threats[random.nextInt(threats.length)])
                .active(true)
                .build();
    }

    private RadarDetectionEvent toEvent(EnemyAircraft enemy) {
        return RadarDetectionEvent.builder()
                .enemyId(enemy.getId())
                .enemyType(enemy.getType())
                .latitude(enemy.getLatitude())
                .longitude(enemy.getLongitude())
                .altitude(enemy.getAltitude())
                .speed(enemy.getSpeed())
                .direction(enemy.getDirection())
                .threatLevel(enemy.getThreatLevel())
                .detectedAt(Instant.now())
                .build();
    }

    private void cacheEnemyPosition(EnemyAircraft enemy) {
        String key = "enemy:" + enemy.getId();
        redisTemplate.opsForHash().putAll(key, java.util.Map.of(
                "id", enemy.getId().toString(),
                "type", enemy.getType().name(),
                "lat", String.valueOf(enemy.getLatitude()),
                "lng", String.valueOf(enemy.getLongitude()),
                "speed", String.valueOf(enemy.getSpeed()),
                "direction", String.valueOf(enemy.getDirection()),
                "altitude", String.valueOf(enemy.getAltitude()),
                "threat", enemy.getThreatLevel().name()
        ));
        redisTemplate.expire(key, 30, TimeUnit.SECONDS);
        redisTemplate.opsForSet().add("enemy:positions", enemy.getId().toString());
    }
}
