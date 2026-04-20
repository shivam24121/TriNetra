package com.trinetra.ai.kafka;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.trinetra.ai.model.EnemyThreat;
import com.trinetra.ai.service.TrajectoryPredictor;
import com.trinetra.ai.service.ThreatPrioritizer;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.TimeUnit;

/**
 * Consumes radar-detections events.
 * For each detected enemy:
 *   1. Updates in-memory threat state
 *   2. Runs trajectory prediction
 *   3. Stores predicted path in Redis for WebSocket gateway to broadcast
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class RadarDetectionConsumer {

    private final TrajectoryPredictor predictor;
    private final ThreatPrioritizer prioritizer;
    private final StringRedisTemplate redisTemplate;
    private final ObjectMapper objectMapper;

    private final Map<UUID, EnemyThreat> trackedThreats = new ConcurrentHashMap<>();

    @KafkaListener(
            topics = "radar-detections",
            groupId = "ai-prediction-group",
            containerFactory = "kafkaListenerContainerFactory"
    )
    public void handleDetection(Map<String, Object> rawEvent) {
        try {
            EnemyThreat threat = EnemyThreat.builder()
                    .enemyId(UUID.fromString(rawEvent.get("enemyId").toString()))
                    .enemyType(rawEvent.get("enemyType").toString())
                    .latitude(Double.parseDouble(rawEvent.get("latitude").toString()))
                    .longitude(Double.parseDouble(rawEvent.get("longitude").toString()))
                    .altitude(Double.parseDouble(rawEvent.get("altitude").toString()))
                    .speed(Double.parseDouble(rawEvent.get("speed").toString()))
                    .heading(Double.parseDouble(rawEvent.get("direction").toString()))
                    .threatLevel(rawEvent.get("threatLevel").toString())
                    .lastSeenMs(System.currentTimeMillis())
                    .build();

            trackedThreats.put(threat.getEnemyId(), threat);

            // Predict trajectory
            var path = predictor.predict(threat);

            // Cache prediction in Redis
            String key = "prediction:" + threat.getEnemyId();
            String json = objectMapper.writeValueAsString(path);
            redisTemplate.opsForValue().set(key, json);
            redisTemplate.expire(key, 30, TimeUnit.SECONDS);

            // Publish prediction update to Redis pub/sub
            redisTemplate.convertAndSend("prediction-updates", objectMapper.writeValueAsString(Map.of(
                    "enemyId", threat.getEnemyId().toString(),
                    "threatLevel", threat.getThreatLevel(),
                    "path", path
            )));

        } catch (Exception e) {
            log.error("Error processing radar detection: {}", e.getMessage());
        }
    }

    public List<EnemyThreat> getPrioritizedThreats() {
        return prioritizer.prioritize(List.copyOf(trackedThreats.values()));
    }
}
