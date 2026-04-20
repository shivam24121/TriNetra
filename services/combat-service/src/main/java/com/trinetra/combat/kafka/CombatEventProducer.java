package com.trinetra.combat.kafka;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Component;

import java.util.Map;

/**
 * Publishes combat events to the combat-events Kafka topic.
 * Events: MISSILE_LAUNCH, ENEMY_DESTROYED, INTERCEPTION_FAILED
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class CombatEventProducer {

    private static final String TOPIC = "combat-events";
    private final KafkaTemplate<String, Object> kafkaTemplate;

    public void publishEvent(String eventType, Map<String, Object> payload) {
        Map<String, Object> event = new java.util.HashMap<>(payload);
        event.put("eventType", eventType);

        kafkaTemplate.send(TOPIC, eventType, event)
                .whenComplete((result, ex) -> {
                    if (ex != null) {
                        log.error("Failed to publish combat event {}: {}", eventType, ex.getMessage());
                    } else {
                        log.info("Combat event published: {}", eventType);
                    }
                });
    }
}
