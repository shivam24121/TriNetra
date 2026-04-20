package com.trinetra.simulation.model;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.UUID;

/**
 * In-memory state of an enemy aircraft during simulation.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SimEnemy {
    private UUID id;
    private String type;
    private double latitude;
    private double longitude;
    private double altitude;
    private double speed;       // knots
    private double heading;     // direction in degrees
    private String threatLevel;
    private boolean active;
}
