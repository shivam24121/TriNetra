package com.trinetra.edge.service;

import com.trinetra.edge.model.EdgeTarget;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import jakarta.annotation.PostConstruct;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

/**
 * EdgeScannerService simulates the local border radar installation.
 *
 * Runs a periodic scan at configured intervals to:
 *  1. Generate new simulated enemy contacts entering this sector.
 *  2. Update coordinates for tracked targets using dead-reckoning physics.
 *  3. Compute live threat scores using the weighted formula:
 *       Score = 0.4 * threatLevelScore
 *             + 0.25 * speedScore
 *             + 0.20 * proximityScore
 *             + 0.15 * heatSignatureScore
 *  4. Apply target aging: each second in airspace escalates threat score.
 *  5. Forward out-of-local-range detections to central Kafka pipeline.
 *  6. Hand locally-ranged detections off to LocalDefenseEngine for intercept.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class EdgeScannerService {

    private final KafkaTemplate<String, Object> kafkaTemplate;

    // Thread-safe map of currently tracked edge targets
    public final Map<String, EdgeTarget> trackedTargets = new ConcurrentHashMap<>();

    // ─── Edge Node Physical Configuration ────────────────────────────────────
    @Value("${edge.node-id}") private String nodeId;
    @Value("${edge.sector}") private String sector;
    @Value("${edge.latitude}") private double edgeLat;
    @Value("${edge.longitude}") private double edgeLng;
    @Value("${edge.local-defense-radius}") private double defenseRadius;
    @Value("${edge.local-sam-count}") private int localSamCount;

    // Active SAM battery count (depletes as missiles fire)
    private int availableSAMs;
    private final Random random = new Random();

    // Constants
    private static final double KM_PER_DEGREE = 111.32;
    private static final double KNOTS_TO_KM_PER_SEC = 1.852 / 3600.0;
    // Spawn zones representing threats coming from across the border
    private static final double[][] SPAWN_ZONES = {
        {34.5, 72.0}, {33.8, 73.5}, {34.0, 71.0},   // Pakistan border
        {35.5, 78.0}, {36.0, 80.0}                   // China border
    };

    @PostConstruct
    public void init() {
        this.availableSAMs = localSamCount;
        log.info("🛡️ Edge Node [{}] Sector [{}] Initialized. SAMs: {}. Defense Radius: {}°",
                nodeId, sector, availableSAMs, defenseRadius);
        // Seed 2 initial simulated threats
        seedInitialThreats();
    }

    /**
     * Main radar scan loop. Runs every 500ms by default.
     * Simulates border ingestion + computes threat score + forwards/tracks.
     */
    @Scheduled(fixedDelayString = "${edge.scan-interval-ms:500}")
    public void performRadarScan() {
        // 1. Randomly spawn new threats (simulates new border crossings)
        if (random.nextInt(10) < 2) {  // 20% chance each scan
            spawnNewThreat();
        }

        // 2. Update physics for all tracked targets
        trackedTargets.values().forEach(this::updateTargetPhysics);

        // 3. Recompute threat scores + apply aging
        trackedTargets.values().forEach(this::recomputeThreatScore);

        // 4. Remove expired targets (left airspace or destroyed)
        trackedTargets.entrySet().removeIf(e -> isTargetExpired(e.getValue()));

        log.debug("[{}] Scan complete. Active tracked targets: {}", nodeId, trackedTargets.size());
    }

    /**
     * Publishes all active tracked targets to central kafka pipeline.
     * Runs every 2 seconds - Central Command receives these as raw radar events.
     */
    @Scheduled(fixedDelay = 2000)
    public void forwardToCentral() {
        trackedTargets.values().stream()
            .filter(t -> !t.isLocalIntercepted())
            .forEach(t -> {
                Map<String, Object> event = buildKafkaEvent(t);
                // Forward to raw pipeline - central AI will classify + score
                kafkaTemplate.send("radar-detections", t.getTargetId(), event);
                log.debug("[{}] Forwarded target {} to central radar-detections", nodeId, t.getTargetId());
            });
    }

    // ─── Physics Engine ───────────────────────────────────────────────────────
    private void updateTargetPhysics(EdgeTarget t) {
        double headingRad = Math.toRadians(t.getHeadingDeg());
        double speedKmPerSec = t.getSpeedKnots() * KNOTS_TO_KM_PER_SEC;
        double dt = 0.5; // 500ms tick in seconds

        double dLat = speedKmPerSec * Math.cos(headingRad) * dt / KM_PER_DEGREE;
        double dLng = speedKmPerSec * Math.sin(headingRad) * dt
                / (KM_PER_DEGREE * Math.cos(Math.toRadians(t.getLatitude())));

        t.setLatitude(t.getLatitude() + dLat);
        t.setLongitude(t.getLongitude() + dLng);
        t.setLastSeenAt(Instant.now());

        // Compute aging: seconds in airspace
        long age = Instant.now().getEpochSecond() - t.getFirstDetectedAt().getEpochSecond();
        t.setAgingSeconds(age);
    }

    // ─── Threat Score Computation ─────────────────────────────────────────────
    /**
     * Weighted Threat Score Formula:
     *
     *   Score = 0.40 * ThreatLevel
     *         + 0.25 * Speed (normalized to 2000 knots max)
     *         + 0.20 * Proximity (to edge node base)
     *         + 0.15 * HeatSignature
     *         + aging bonus (escalates score by 0.5 per minute in airspace)
     */
    private void recomputeThreatScore(EdgeTarget t) {
        double tlScore = switch (t.getThreatLevel()) {
            case "CRITICAL" -> 100.0;
            case "HIGH"     -> 75.0;
            case "MEDIUM"   -> 50.0;
            default         -> 25.0;
        };

        double speedScore = Math.min(100.0, t.getSpeedKnots() / 20.0);

        double distToDeg = Math.hypot(t.getLatitude() - edgeLat, t.getLongitude() - edgeLng);
        double distKm = distToDeg * KM_PER_DEGREE;
        double proximityScore = Math.max(0, 100.0 - distKm / 2.0);

        double heatScore = t.getHeatSignature();

        // Aging bonus: targets that have been in airspace longer are escalated
        double agingBonus = Math.min(20.0, t.getAgingSeconds() / 60.0 * 0.5);

        double rawScore = 0.40 * tlScore + 0.25 * speedScore
                        + 0.20 * proximityScore + 0.15 * heatScore + agingBonus;
        t.setThreatScore(Math.min(100.0, rawScore));

        // Auto-escalate threat level based on proximity aging
        if (t.getThreatScore() >= 80 && !"CRITICAL".equals(t.getThreatLevel())) {
            log.warn("[{}] ⚠️ Target {} ESCALATED to CRITICAL due to proximity aging!", nodeId, t.getTargetId());
            t.setThreatLevel("CRITICAL");
        } else if (t.getThreatScore() >= 60 && "LOW".equals(t.getThreatLevel())) {
            t.setThreatLevel("MEDIUM");
        }
    }

    // ─── Spawning ─────────────────────────────────────────────────────────────
    private void spawnNewThreat() {
        double[] zone = SPAWN_ZONES[random.nextInt(SPAWN_ZONES.length)];
        String[] types = {"F-16", "JF-17", "DRONE", "BALLISTIC", "UNKNOWN"};
        String[] levels = {"LOW", "MEDIUM", "HIGH", "CRITICAL"};
        String type = types[random.nextInt(types.length)];
        String level = levels[random.nextInt(levels.length)];

        EdgeTarget t = EdgeTarget.builder()
            .targetId("EDGE-" + nodeId + "-" + UUID.randomUUID().toString().substring(0, 6).toUpperCase())
            .targetType(type)
            .latitude(zone[0] + (random.nextDouble() - 0.5) * 0.5)
            .longitude(zone[1] + (random.nextDouble() - 0.5) * 0.5)
            .altitude(type.equals("DRONE") ? 3000 : type.equals("BALLISTIC") ? 80000 : 32000)
            .speedKnots(type.equals("DRONE") ? 150 + random.nextDouble() * 100
                       : type.equals("BALLISTIC") ? 1800 + random.nextDouble() * 200
                       : 500 + random.nextDouble() * 800)
            .headingDeg(120 + random.nextDouble() * 60)  // Pointing inward
            .heatSignature(type.equals("BALLISTIC") ? 90 + random.nextDouble() * 10
                          : type.equals("DRONE") ? 10 + random.nextDouble() * 20
                          : 50 + random.nextDouble() * 40)
            .threatLevel(level)
            .threatScore(0.0)
            .firstDetectedAt(Instant.now())
            .lastSeenAt(Instant.now())
            .agingSeconds(0)
            .localLocked(false)
            .localIntercepted(false)
            .outOfRange(false)
            .centralLocked(false)
            .centralDirective("NONE")
            .engagementDecision("TRACKING")
            .build();

        trackedTargets.put(t.getTargetId(), t);
        log.info("[{}] 🔴 NEW CONTACT: {} [{}] @ Lat:{} Lng:{} Speed:{}kts Heading:{}°",
                nodeId, t.getTargetId(), type,
                String.format("%.2f", t.getLatitude()),
                String.format("%.2f", t.getLongitude()),
                (int) t.getSpeedKnots(), (int) t.getHeadingDeg());
    }

    private void seedInitialThreats() {
        // Seed 2 threats immediately at startup for demo purposes
        spawnNewThreat();
        spawnNewThreat();
    }

    private boolean isTargetExpired(EdgeTarget t) {
        // Remove if it has flown out of the airspace boundary
        return t.getLatitude() < 22 || t.getLatitude() > 38
            || t.getLongitude() < 68 || t.getLongitude() > 98
            || "DESTROYED".equals(t.getEngagementDecision());
    }

    private Map<String, Object> buildKafkaEvent(EdgeTarget t) {
        Map<String, Object> event = new HashMap<>();
        event.put("enemyId", t.getTargetId());
        event.put("enemyType", t.getTargetType());
        event.put("latitude", t.getLatitude());
        event.put("longitude", t.getLongitude());
        event.put("altitude", t.getAltitude());
        event.put("speed", t.getSpeedKnots());
        event.put("direction", t.getHeadingDeg());
        event.put("threatLevel", t.getThreatLevel());
        event.put("heatSignature", t.getHeatSignature());
        event.put("sourceNodeId", nodeId);
        event.put("detectedAt", Instant.now().toString());
        return event;
    }

    public int getAvailableSAMs() { return availableSAMs; }
    public void decrementSAM() { if (availableSAMs > 0) availableSAMs--; }
    public String getNodeId() { return nodeId; }
    public String getSector() { return sector; }
    public double getEdgeLat() { return edgeLat; }
    public double getEdgeLng() { return edgeLng; }
}
