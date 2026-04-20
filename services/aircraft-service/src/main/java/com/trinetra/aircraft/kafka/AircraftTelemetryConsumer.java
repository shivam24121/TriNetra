package com.trinetra.aircraft.kafka;

import com.trinetra.aircraft.cache.RedisAircraftCache;
import com.trinetra.aircraft.event.AircraftTelemetryEvent;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

/**
 * Consumes aircraft-telemetry events from Kafka.
 * Updates Redis cache with latest positions.
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class AircraftTelemetryConsumer {

    private final RedisAircraftCache redisCache;

    @KafkaListener(
            topics = "aircraft-telemetry",
            groupId = "aircraft-service-group",
            containerFactory = "kafkaListenerContainerFactory"
    )
    public void consumeTelemetry(AircraftTelemetryEvent event) {
        try {
            redisCache.updateAircraftPosition(event);
            log.debug("Updated position for aircraft {}: lat={}, lng={}",
                    event.getCallSign(), event.getLatitude(), event.getLongitude());
        } catch (Exception e) {
            log.error("Error processing telemetry for aircraft {}: {}", event.getAircraftId(), e.getMessage());
        }
    }
}
