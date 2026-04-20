package com.trinetra.simulation.engine;

import com.trinetra.simulation.model.SimAircraft;
import com.trinetra.simulation.model.SimEnemy;
import org.springframework.stereotype.Component;

/**
 * Core movement algorithm.
 *
 * Uses dead-reckoning:
 *   newLat = lat + speed * cos(heading) * deltaTime
 *   newLng = lng + speed * sin(heading) * deltaTime
 *
 * Speed is in knots; 1 knot ≈ 1.852 km/h.
 * deltaTime in seconds.
 * Earth degree ≈ 111.32 km.
 */
@Component
public class MovementCalculator {

    private static final double KM_PER_DEGREE = 111.32;
    private static final double KNOTS_TO_KM_PER_SEC = 1.852 / 3600.0;

    /**
     * Compute new position for a friendly aircraft.
     * @param aircraft current state
     * @param deltaTimeSec simulation tick in seconds
     */
    public void move(SimAircraft aircraft, double deltaTimeSec) {
        double headingRad = Math.toRadians(aircraft.getHeading());
        double speedKmPerSec = aircraft.getSpeed() * KNOTS_TO_KM_PER_SEC;

        double dLat = speedKmPerSec * Math.cos(headingRad) * deltaTimeSec / KM_PER_DEGREE;
        double dLng = speedKmPerSec * Math.sin(headingRad) * deltaTimeSec /
                (KM_PER_DEGREE * Math.cos(Math.toRadians(aircraft.getLatitude())));

        aircraft.setLatitude(aircraft.getLatitude() + dLat);
        aircraft.setLongitude(aircraft.getLongitude() + dLng);

        // Bounce off boundaries to stay in airspace
        bounceAircraft(aircraft);

        // Slowly drain fuel
        aircraft.setFuelLevel(Math.max(0, aircraft.getFuelLevel() - 0.001 * deltaTimeSec));
    }

    /**
     * Compute new position for an enemy aircraft.
     * @param enemy current state
     * @param deltaTimeSec simulation tick in seconds
     */
    public void move(SimEnemy enemy, double deltaTimeSec) {
        double headingRad = Math.toRadians(enemy.getHeading());
        double speedKmPerSec = enemy.getSpeed() * KNOTS_TO_KM_PER_SEC;

        double dLat = speedKmPerSec * Math.cos(headingRad) * deltaTimeSec / KM_PER_DEGREE;
        double dLng = speedKmPerSec * Math.sin(headingRad) * deltaTimeSec /
                (KM_PER_DEGREE * Math.cos(Math.toRadians(enemy.getLatitude())));

        enemy.setLatitude(enemy.getLatitude() + dLat);
        enemy.setLongitude(enemy.getLongitude() + dLng);

        bounceEnemy(enemy);
    }

    private void bounceAircraft(SimAircraft a) {
        if (a.getLatitude() < 8.0 || a.getLatitude() > 37.0) {
            a.setHeading((360 - a.getHeading() + 180) % 360);
        }
        if (a.getLongitude() < 68.0 || a.getLongitude() > 97.0) {
            a.setHeading((360 - a.getHeading()) % 360);
        }
        a.setLatitude(Math.max(8.0, Math.min(37.0, a.getLatitude())));
        a.setLongitude(Math.max(68.0, Math.min(97.0, a.getLongitude())));
    }

    private void bounceEnemy(SimEnemy e) {
        if (e.getLatitude() < 8.0 || e.getLatitude() > 37.0) {
            e.setHeading((360 - e.getHeading() + 180) % 360);
        }
        if (e.getLongitude() < 68.0 || e.getLongitude() > 97.0) {
            e.setHeading((360 - e.getHeading()) % 360);
        }
        e.setLatitude(Math.max(8.0, Math.min(37.0, e.getLatitude())));
        e.setLongitude(Math.max(68.0, Math.min(97.0, e.getLongitude())));
    }
}
