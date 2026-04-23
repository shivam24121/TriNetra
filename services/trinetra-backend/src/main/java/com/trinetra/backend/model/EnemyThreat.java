package com.trinetra.backend.model;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.UUID;

/**
 * Snapshot of a tracked enemy threat.
 * Updated every time a radar-detections event arrives.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class EnemyThreat {
    private UUID enemyId;
    private String enemyType;
    private double latitude;
    private double longitude;
    private double altitude;
    private double speed;
    private double heading;         // degrees 0-360
    private String threatLevel;
    private long lastSeenMs;        // System.currentTimeMillis()
}
