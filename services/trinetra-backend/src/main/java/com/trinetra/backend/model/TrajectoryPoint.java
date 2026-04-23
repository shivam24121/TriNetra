package com.trinetra.backend.model;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * A single point in a predicted enemy trajectory path.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class TrajectoryPoint {
    private double latitude;
    private double longitude;
    private double altitude;
    private long timestamp;   // epoch millis
}
