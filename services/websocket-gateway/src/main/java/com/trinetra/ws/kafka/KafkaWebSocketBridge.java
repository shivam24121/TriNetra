package com.trinetra.ws.kafka;

import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;

import java.util.Map;

/**
 * Bridges all Kafka topics to STOMP WebSocket topics.
 *
 * Flow:
 *   Kafka topic      →  WebSocket STOMP topic
 *   ─────────────────────────────────────────
 *   aircraft-telemetry  → /topic/airspace
 *   radar-detections    → /topic/threats
 *   combat-events       → /topic/combat
 *   mission-events      → /topic/missions
 *
 * This is the single push-data path to all connected frontends.
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class KafkaWebSocketBridge {

    private final SimpMessagingTemplate messagingTemplate;
    private final ObjectMapper objectMapper;

    @KafkaListener(
            topics = "aircraft-telemetry",
            groupId = "ws-gateway-aircraft",
            containerFactory = "kafkaListenerContainerFactory"
    )
    public void onAircraftTelemetry(Map<String, Object> event) {
        try {
            messagingTemplate.convertAndSend("/topic/airspace", event);
            log.trace("Broadcast aircraft update: {}", event.get("callSign"));
        } catch (Exception e) {
            log.error("Failed to broadcast aircraft telemetry: {}", e.getMessage());
        }
    }

    @KafkaListener(
            topics = "radar-detections",
            groupId = "ws-gateway-radar",
            containerFactory = "kafkaListenerContainerFactory"
    )
    public void onRadarDetection(Map<String, Object> event) {
        try {
            messagingTemplate.convertAndSend("/topic/threats", event);
            log.debug("Broadcast radar detection: enemy={}", event.get("enemyId"));
        } catch (Exception e) {
            log.error("Failed to broadcast radar detection: {}", e.getMessage());
        }
    }

    @KafkaListener(
            topics = "combat-events",
            groupId = "ws-gateway-combat",
            containerFactory = "kafkaListenerContainerFactory"
    )
    public void onCombatEvent(Map<String, Object> event) {
        try {
            messagingTemplate.convertAndSend("/topic/combat", event);
            log.info("Broadcast combat event: {}", event.get("eventType"));
        } catch (Exception e) {
            log.error("Failed to broadcast combat event: {}", e.getMessage());
        }
    }

    @KafkaListener(
            topics = "mission-events",
            groupId = "ws-gateway-missions",
            containerFactory = "kafkaListenerContainerFactory"
    )
    public void onMissionEvent(Map<String, Object> event) {
        try {
            messagingTemplate.convertAndSend("/topic/missions", event);
            log.info("Broadcast mission event: {} for mission {}",
                    event.get("eventType"), event.get("missionId"));
        } catch (Exception e) {
            log.error("Failed to broadcast mission event: {}", e.getMessage());
        }
    }
}
