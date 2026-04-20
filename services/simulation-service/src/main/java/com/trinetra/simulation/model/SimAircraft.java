package com.trinetra.simulation.model;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.UUID;

/**
 * In-memory state of a friendly aircraft during simulation.
 * Loaded from Redis on startup, updated each tick.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SimAircraft {
    private UUID id;
    private String callSign;
    private String type;
    private String status;
    private double latitude;
    private double longitude;
    private double altitude;
    private double speed;       // knots - converted to deg/sec internally
    private double heading;     // degrees 0-360
    private double fuelLevel;
}
