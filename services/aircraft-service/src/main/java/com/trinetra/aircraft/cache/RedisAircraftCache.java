package com.trinetra.aircraft.cache;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.trinetra.aircraft.event.AircraftTelemetryEvent;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.TimeUnit;

/**
 * Redis cache for aircraft positions.
 *
 * Key structure:
 *   aircraft:{id}  → Hash with all telemetry fields
 *   aircraft:positions → Set of all active aircraft IDs
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class RedisAircraftCache {

    private static final String POSITIONS_KEY = "aircraft:positions";
    private static final String AIRCRAFT_PREFIX = "aircraft:";
    private static final long TTL_SECONDS = 30;

    private final StringRedisTemplate redisTemplate;
    private final ObjectMapper objectMapper;

    public void updateAircraftPosition(AircraftTelemetryEvent event) {
        try {
            String key = AIRCRAFT_PREFIX + event.getAircraftId();

            Map<String, String> fields = Map.of(
                    "id", event.getAircraftId().toString(),
                    "callSign", event.getCallSign(),
                    "lat", String.valueOf(event.getLatitude()),
                    "lng", String.valueOf(event.getLongitude()),
                    "speed", String.valueOf(event.getSpeed()),
                    "altitude", String.valueOf(event.getAltitude()),
                    "heading", String.valueOf(event.getHeading()),
                    "fuel", String.valueOf(event.getFuelLevel()),
                    "status", event.getStatus(),
                    "type", event.getType()
            );

            redisTemplate.opsForHash().putAll(key, fields);
            redisTemplate.expire(key, TTL_SECONDS, TimeUnit.SECONDS);

            // Track all active aircraft IDs
            redisTemplate.opsForSet().add(POSITIONS_KEY, event.getAircraftId().toString());

            // Publish to Redis pub/sub for WebSocket Gateway
            String json = objectMapper.writeValueAsString(event);
            redisTemplate.convertAndSend("aircraft-updates", json);

        } catch (Exception e) {
            log.error("Failed to update aircraft cache for {}: {}", event.getAircraftId(), e.getMessage());
        }
    }

    public List<Map<Object, Object>> getAllAircraftPositions() {
        var ids = redisTemplate.opsForSet().members(POSITIONS_KEY);
        List<Map<Object, Object>> positions = new ArrayList<>();
        if (ids != null) {
            for (String id : ids) {
                Map<Object, Object> data = redisTemplate.opsForHash().entries(AIRCRAFT_PREFIX + id);
                if (!data.isEmpty()) {
                    positions.add(data);
                }
            }
        }
        return positions;
    }
}
