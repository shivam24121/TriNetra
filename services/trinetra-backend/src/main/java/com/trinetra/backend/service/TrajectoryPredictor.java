package com.trinetra.backend.service;

import com.trinetra.backend.model.EnemyThreat;
import com.trinetra.backend.model.TrajectoryPoint;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;

/**
 * Dead-reckoning trajectory predictor.
 *
 * Estimates enemy position for the next 60 seconds at 5-second intervals.
 * Uses the same movement formula as the simulation engine:
 *   newLat = lat + speed * cos(heading) * deltaTime
 *   newLng = lng + speed * sin(heading) * deltaTime
 *
 * This is a physics-based AI prediction (no ML model required).
 * Future enhancement: apply Kalman filtering for noise reduction.
 */
@Service
public class TrajectoryPredictor {

    private static final double KM_PER_DEGREE = 111.32;
    private static final double KNOTS_TO_KM_PER_SEC = 1.852 / 3600.0;

    // Predict 60 seconds ahead in 5-second steps = 12 points
    private static final int PREDICTION_HORIZON_SEC = 60;
    private static final int STEP_SEC = 5;

    /**
     * Predict trajectory path for an enemy threat.
     * @param threat current known state
     * @return list of predicted positions [{lat, lng, timestamp}]
     */
    public List<TrajectoryPoint> predict(EnemyThreat threat) {
        List<TrajectoryPoint> path = new ArrayList<>();

        double lat = threat.getLatitude();
        double lng = threat.getLongitude();
        double alt = threat.getAltitude();
        double headingRad = Math.toRadians(threat.getHeading());
        double speedKmPerSec = threat.getSpeed() * KNOTS_TO_KM_PER_SEC;

        long now = System.currentTimeMillis();

        for (int t = STEP_SEC; t <= PREDICTION_HORIZON_SEC; t += STEP_SEC) {
            double dLat = speedKmPerSec * Math.cos(headingRad) * t / KM_PER_DEGREE;
            double dLng = speedKmPerSec * Math.sin(headingRad) * t /
                    (KM_PER_DEGREE * Math.cos(Math.toRadians(lat)));

            path.add(TrajectoryPoint.builder()
                    .latitude(lat + dLat)
                    .longitude(lng + dLng)
                    .altitude(alt)
                    .timestamp(now + (long) t * 1000)
                    .build());
        }

        return path;
    }
}
