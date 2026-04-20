package com.trinetra.aircraft.event;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;
import java.util.UUID;

/**
 * Kafka event published when aircraft telemetry updates.
 * Consumed by: Aircraft Service (Redis cache), WebSocket Gateway (broadcast)
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AircraftTelemetryEvent {
    private UUID aircraftId;
    private String callSign;
    private double latitude;
    private double longitude;
    private double speed;
    private double altitude;
    private double heading;
    private double fuelLevel;
    private String status;
    private String type;
    private Instant timestamp;
}
