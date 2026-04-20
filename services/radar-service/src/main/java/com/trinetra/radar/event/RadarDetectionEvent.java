package com.trinetra.radar.event;

import com.trinetra.radar.entity.EnemyType;
import com.trinetra.radar.entity.ThreatLevel;
import lombok.*;

import java.time.Instant;
import java.util.UUID;

/**
 * Kafka event published when radar detects an enemy.
 * Topic: radar-detections
 * Consumers: AI Prediction Service, Combat Service, WebSocket Gateway
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class RadarDetectionEvent {
    private UUID enemyId;
    private EnemyType enemyType;
    private double latitude;
    private double longitude;
    private double altitude;
    private double speed;
    private double direction;   // heading degrees
    private ThreatLevel threatLevel;
    private Instant detectedAt;
}
