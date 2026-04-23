package com.trinetra.backend.service;

import com.trinetra.backend.kafka.CombatEventProducer;
import io.github.resilience4j.circuitbreaker.annotation.CircuitBreaker;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;

import java.util.Map;
import java.util.Random;
import java.util.UUID;

/**
 * Combat simulation with Resilience4j circuit breaker.
 *
 * When a fighter is assigned to a target:
 *  1. Simulate missile launch
 *  2. Calculate intercept probability based on range + threat level
 *  3. Publish MISSILE_LAUNCH → combat-events
 *  4. After delay, publish ENEMY_DESTROYED or INTERCEPTION_FAILED
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class CombatSimulator {

    private final CombatEventProducer eventProducer;
    private final RestTemplate restTemplate;
    private final Random random = new Random();

    /**
     * Attempt to intercept an enemy aircraft.
     * Circuit breaker: if mission-service is down, fallback gracefully.
     */
    @CircuitBreaker(name = "combat-to-mission", fallbackMethod = "interceptFallback")
    public Map<String, Object> intercept(String aircraftId, String enemyId) {
        log.info("COMBAT: Aircraft {} engaging enemy {}", aircraftId, enemyId);

        // Publish missile launch event
        eventProducer.publishEvent("MISSILE_LAUNCH", Map.of(
                "aircraftId", aircraftId,
                "enemyId", enemyId,
                "timestamp", System.currentTimeMillis()
        ));

        // Simulate intercept probability (60-90% success rate)
        double successProb = 0.6 + random.nextDouble() * 0.3;
        boolean success = random.nextDouble() < successProb;

        String eventType = success ? "ENEMY_DESTROYED" : "INTERCEPTION_FAILED";
        eventProducer.publishEvent(eventType, Map.of(
                "aircraftId", aircraftId,
                "enemyId", enemyId,
                "success", success,
                "timestamp", System.currentTimeMillis()
        ));

        // Notify mission service via REST (protected by circuit breaker)
        try {
            String missionServiceUrl = System.getenv().getOrDefault(
                    "MISSION_SERVICE_URL", "http://mission-service:8087");
            restTemplate.postForObject(
                    missionServiceUrl + "/api/missions/combat-result",
                    Map.of("aircraftId", aircraftId, "enemyId", enemyId, "success", success),
                    Void.class
            );
        } catch (Exception e) {
            log.warn("Mission service unavailable, combat result not updated: {}", e.getMessage());
        }

        return Map.of(
                "aircraftId", aircraftId,
                "enemyId", enemyId,
                "event", eventType,
                "success", success
        );
    }

    /**
     * Fallback when mission service circuit breaker opens.
     */
    public Map<String, Object> interceptFallback(String aircraftId, String enemyId, Exception ex) {
        log.warn("Circuit breaker open for combat-to-mission. Fallback triggered for aircraft {}",
                aircraftId);
        eventProducer.publishEvent("INTERCEPTION_FAILED", Map.of(
                "aircraftId", aircraftId,
                "enemyId", enemyId,
                "reason", "mission_service_unavailable",
                "timestamp", System.currentTimeMillis()
        ));
        return Map.of(
                "aircraftId", aircraftId,
                "enemyId", enemyId,
                "event", "INTERCEPTION_FAILED",
                "success", false,
                "fallback", true
        );
    }
}
