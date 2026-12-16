package com.trinetra.edge.controller;

import com.trinetra.edge.model.EdgeTarget;
import com.trinetra.edge.service.EdgeScannerService;
import com.trinetra.edge.service.LocalDefenseEngine;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;

/**
 * EdgeController exposes REST endpoints for:
 *
 *   GET  /api/edge/status       - Full edge node operational status
 *   GET  /api/edge/threats      - All tracked threats + engagement decisions
 *   GET  /api/edge/threats/critical - Only CRITICAL and HIGH threats
 *   POST /api/edge/veto/{intentId}  - Commander ABORT / Veto pending intercept
 *   POST /api/edge/simulate/incursion - Manual test: inject a simulated threat
 *   GET  /api/edge/metrics      - SAM count, intercept stats
 */
@RestController
@RequestMapping("/api/edge")
@RequiredArgsConstructor
@CrossOrigin(origins = "*")
public class EdgeController {

    private final EdgeScannerService scannerService;
    private final LocalDefenseEngine defenseEngine;

    // ─── STATUS ───────────────────────────────────────────────────────────────
    @GetMapping("/status")
    public ResponseEntity<Map<String, Object>> getStatus() {
        Map<String, Object> status = new LinkedHashMap<>();
        status.put("nodeId", scannerService.getNodeId());
        status.put("sector", scannerService.getSector());
        status.put("nodeLatitude", scannerService.getEdgeLat());
        status.put("nodeLongitude", scannerService.getEdgeLng());
        status.put("operationalMode", "AUTONOMOUS_AP");
        status.put("capProfile", "Availability > Consistency");
        status.put("availableSAMs", scannerService.getAvailableSAMs());
        status.put("activeTrackedTargets", scannerService.trackedTargets.size());
        status.put("criticalThreats", countByLevel("CRITICAL"));
        status.put("highThreats", countByLevel("HIGH"));
        status.put("mediumThreats", countByLevel("MEDIUM"));
        status.put("lowThreats", countByLevel("LOW"));
        status.put("timestamp", Instant.now().toString());
        return ResponseEntity.ok(status);
    }

    // ─── THREATS ──────────────────────────────────────────────────────────────
    @GetMapping("/threats")
    public ResponseEntity<List<Map<String, Object>>> getAllThreats() {
        List<Map<String, Object>> threats = scannerService.trackedTargets.values().stream()
            .sorted(Comparator.comparingDouble(EdgeTarget::getThreatScore).reversed())
            .map(this::serializeTarget)
            .collect(Collectors.toList());
        return ResponseEntity.ok(threats);
    }

    @GetMapping("/threats/critical")
    public ResponseEntity<List<Map<String, Object>>> getCriticalThreats() {
        List<Map<String, Object>> threats = scannerService.trackedTargets.values().stream()
            .filter(t -> "CRITICAL".equals(t.getThreatLevel()) || "HIGH".equals(t.getThreatLevel()))
            .sorted(Comparator.comparingDouble(EdgeTarget::getThreatScore).reversed())
            .map(this::serializeTarget)
            .collect(Collectors.toList());
        return ResponseEntity.ok(threats);
    }

    // ─── VETO / ABORT ─────────────────────────────────────────────────────────
    @PostMapping("/veto/{intentId}")
    public ResponseEntity<Map<String, Object>> vetoIntercept(@PathVariable String intentId) {
        boolean success = defenseEngine.vetoIntercept(intentId);
        Map<String, Object> result = new HashMap<>();
        result.put("intentId", intentId);
        result.put("vetoed", success);
        result.put("message", success
            ? "✅ Intercept ABORTED. SAM battery stood down."
            : "❌ VETO FAILED. SAM may have already launched.");
        result.put("timestamp", Instant.now().toString());
        return ResponseEntity.ok(result);
    }

    // ─── MANUAL INCURSION TEST ────────────────────────────────────────────────
    @PostMapping("/simulate/incursion")
    public ResponseEntity<Map<String, Object>> simulateIncursion(
            @RequestParam(defaultValue = "F-16") String type,
            @RequestParam(defaultValue = "HIGH") String threatLevel,
            @RequestParam(defaultValue = "33.5") double lat,
            @RequestParam(defaultValue = "74.5") double lng) {

        EdgeTarget injected = EdgeTarget.builder()
            .targetId("SIM-" + UUID.randomUUID().toString().substring(0, 6).toUpperCase())
            .targetType(type)
            .latitude(lat)
            .longitude(lng)
            .altitude(32000)
            .speedKnots(800)
            .headingDeg(135)
            .heatSignature(70)
            .threatLevel(threatLevel)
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

        scannerService.trackedTargets.put(injected.getTargetId(), injected);

        Map<String, Object> response = new HashMap<>();
        response.put("injected", true);
        response.put("targetId", injected.getTargetId());
        response.put("type", type);
        response.put("threatLevel", threatLevel);
        response.put("message", "Simulated incursion injected into edge tracker.");
        return ResponseEntity.ok(response);
    }

    // ─── METRICS ──────────────────────────────────────────────────────────────
    @GetMapping("/metrics")
    public ResponseEntity<Map<String, Object>> getMetrics() {
        Map<String, Object> metrics = new LinkedHashMap<>();
        metrics.put("nodeId", scannerService.getNodeId());
        metrics.put("availableSAMs", scannerService.getAvailableSAMs());
        metrics.put("totalTracked", scannerService.trackedTargets.size());
        metrics.put("locallyIntercepted",
            scannerService.trackedTargets.values().stream().filter(EdgeTarget::isLocalIntercepted).count());
        metrics.put("heldByCentral",
            scannerService.trackedTargets.values().stream()
                .filter(t -> t.getEngagementDecision().startsWith("HOLDING")).count());
        metrics.put("outOfRange",
            scannerService.trackedTargets.values().stream().filter(EdgeTarget::isOutOfRange).count());
        metrics.put("averageThreatScore",
            scannerService.trackedTargets.values().stream()
                .mapToDouble(EdgeTarget::getThreatScore).average().orElse(0.0));
        metrics.put("timestamp", Instant.now().toString());
        return ResponseEntity.ok(metrics);
    }

    // ─── Helpers ──────────────────────────────────────────────────────────────
    private long countByLevel(String level) {
        return scannerService.trackedTargets.values().stream()
            .filter(t -> level.equals(t.getThreatLevel())).count();
    }

    private Map<String, Object> serializeTarget(EdgeTarget t) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("targetId", t.getTargetId());
        m.put("targetType", t.getTargetType());
        m.put("latitude", t.getLatitude());
        m.put("longitude", t.getLongitude());
        m.put("altitude", t.getAltitude());
        m.put("speedKnots", t.getSpeedKnots());
        m.put("headingDeg", t.getHeadingDeg());
        m.put("heatSignature", t.getHeatSignature());
        m.put("threatLevel", t.getThreatLevel());
        m.put("threatScore", String.format("%.1f", t.getThreatScore()));
        m.put("agingSeconds", t.getAgingSeconds());
        m.put("centralDirective", t.getCentralDirective());
        m.put("centralAssetId", t.getCentralAssetId());
        m.put("engagementDecision", t.getEngagementDecision());
        m.put("localLocked", t.isLocalLocked());
        m.put("localIntercepted", t.isLocalIntercepted());
        m.put("centralLocked", t.isCentralLocked());
        m.put("lastSeenAt", t.getLastSeenAt() != null ? t.getLastSeenAt().toString() : null);
        return m;
    }
}
