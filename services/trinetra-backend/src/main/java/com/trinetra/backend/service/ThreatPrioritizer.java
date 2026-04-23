package com.trinetra.backend.service;

import com.trinetra.backend.model.EnemyThreat;
import org.springframework.stereotype.Service;

import java.util.Comparator;
import java.util.List;

/**
 * Ranks enemy threats by combined priority score.
 *
 * Score = w1 * threatLevelScore + w2 * speedScore + w3 * proximityScore
 *
 * Higher score = higher priority = intercept first.
 */
@Service
public class ThreatPrioritizer {

    // Friendly base location (New Delhi approximate)
    private static final double BASE_LAT = 28.6139;
    private static final double BASE_LNG = 77.2090;

    public List<EnemyThreat> prioritize(List<EnemyThreat> threats) {
        return threats.stream()
                .sorted(Comparator.comparingDouble(this::score).reversed())
                .toList();
    }

    public double score(EnemyThreat threat) {
        double threatScore = switch (threat.getThreatLevel()) {
            case "CRITICAL" -> 100.0;
            case "HIGH"     -> 75.0;
            case "MEDIUM"   -> 50.0;
            default         -> 25.0;  // LOW
        };

        // Speed score: normalized 0-100 (max 2000 knots = missiles)
        double speedScore = Math.min(100.0, threat.getSpeed() / 20.0);

        // Proximity score: inverse of distance to base (0-100)
        double distance = haversineKm(threat.getLatitude(), threat.getLongitude(), BASE_LAT, BASE_LNG);
        double proximityScore = Math.max(0, 100.0 - distance);

        // Weighted sum (threat level matters most)
        return 0.5 * threatScore + 0.3 * speedScore + 0.2 * proximityScore;
    }

    private double haversineKm(double lat1, double lng1, double lat2, double lng2) {
        final double R = 6371.0;
        double dLat = Math.toRadians(lat2 - lat1);
        double dLng = Math.toRadians(lng2 - lng1);
        double a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
                + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2))
                * Math.sin(dLng / 2) * Math.sin(dLng / 2);
        return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    }
}
