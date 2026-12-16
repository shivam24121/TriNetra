package com.trinetra.edge.service;

import com.trinetra.edge.model.EdgeTarget;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.*;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

/**
 * LocalDefenseEngine is the autonomous combat brain of the Edge Node.
 *
 * This is the system that decides whether to engage or hold, and manages
 * the 3-second Veto Window before any SAM is fired.
 *
 * DECISION ALGORITHM:
 *
 *   For each tracked target:
 *
 *   1. CHECK HOLD-ALL-FIRE (Emergency Broadcast)
 *      If central issued HOLD_ALL_FIRE and it's not expired, skip ALL engagements.
 *
 *   2. CHECK CENTRAL DIRECTIVE (Advisory - Non-Blocking)
 *      Read central advice from Redis key: "central-advice:{targetId}"
 *      If directive is TARGET_LOCKED_BY_AIR or TARGET_LOCKED_BY_MISSILE, HOLD FIRE.
 *
 *   3. CHECK SAM AVAILABILITY
 *      If no SAMs available, escalate to central and skip.
 *
 *   4. CHECK TARGET WITHIN RANGE
 *      If target distance > edge.local-defense-radius, skip (Central handles it).
 *
 *   5. SCHEDULE INTERCEPT WITH VETO WINDOW
 *      Publish INTERCEPT_INTENT to Kafka.
 *      Schedule actual SAM launch after 3-second veto window.
 *
 *   PROBABILITY AGGREGATION (Under-Allocation):
 *      For HIGH/CRITICAL threats with only 1 SAM available,
 *      calculate single-shot intercept probability. If < 40%,
 *      launch a 2-SAM salvo fire to raise cumulative probability.
 *
 *   SLEDGEHAMMER-VS-FLY PREVENTION:
 *      If only HIGH-value assets are available and the threat is LOW/MEDIUM,
 *      HOLD until target reaches Point-of-No-Return threshold.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class LocalDefenseEngine {

    private final EdgeScannerService scannerService;
    private final StringRedisTemplate redisTemplate;
    private final KafkaTemplate<String, Object> kafkaTemplate;

    @Value("${edge.node-id}") private String nodeId;
    @Value("${edge.local-defense-radius}") private double defenseRadius;
    @Value("${edge.latitude}") private double edgeLat;
    @Value("${edge.longitude}") private double edgeLng;

    // Registry of pending veto-window timers (intentId -> cancellable future)
    private final Map<String, ScheduledFuture<?>> pendingIntents = new java.util.concurrent.ConcurrentHashMap<>();
    private final ScheduledExecutorService vetoScheduler = Executors.newScheduledThreadPool(4);
    private final Random random = new Random();

    // Single-shot intercept probability by threat level (base values)
    private static final Map<String, Double> SINGLE_SHOT_P = Map.of(
        "CRITICAL", 0.30,  // Ballistic missiles are hardest to intercept
        "HIGH",     0.55,
        "MEDIUM",   0.72,
        "LOW",      0.88
    );

    /**
     * Main defense decision loop. Runs every 200ms.
     */
    @Scheduled(fixedDelayString = "${edge.defense-check-ms:200}")
    public void evaluateAllTargets() {
        // Emergency hold-all-fire check
        String holdAllFire = redisTemplate.opsForValue().get("edge:hold-all-fire");
        if ("true".equals(holdAllFire)) {
            log.warn("[{}] 🚨 HOLD ALL FIRE active. Skipping all engagements.", nodeId);
            return;
        }

        scannerService.trackedTargets.values().forEach(this::evaluateSingleTarget);
    }

    private void evaluateSingleTarget(EdgeTarget target) {
        // Skip already-locked or already-intercepted targets
        if (target.isLocalLocked() || target.isLocalIntercepted()) return;

        // ─── STEP 1: Check central advisory ──────────────────────────────────
        String centralAdvice = readCentralAdvice(target.getTargetId());
        if (isHoldDirective(centralAdvice)) {
            target.setEngagementDecision("HOLDING - CENTRAL: " + centralAdvice);
            return;
        }

        // ─── STEP 2: Check SAM availability ──────────────────────────────────
        if (scannerService.getAvailableSAMs() <= 0) {
            target.setEngagementDecision("SAM_DEPLETED - FORWARDED_TO_CENTRAL");
            publishEscalationAlert(target, "SAM_DEPLETED");
            return;
        }

        // ─── STEP 3: Check if target is within local defense range ───────────
        double dist = Math.hypot(target.getLatitude() - edgeLat, target.getLongitude() - edgeLng);
        if (dist > defenseRadius) {
            target.setOutOfRange(true);
            target.setEngagementDecision("OUT_OF_RANGE - TRACKED_FOR_CENTRAL");
            return;
        }

        // ─── STEP 4: Sledgehammer vs Fly prevention ───────────────────────────
        if (isLowPriorityTarget(target) && !isNearPointOfNoReturn(target, dist)) {
            target.setEngagementDecision("HOLDING - LOW_VALUE_TARGET - SAVING_AMMO");
            return;
        }

        // ─── STEP 5: Calculate intercept probability & determine salvo count ─
        int salvoCount = calculateSalvoCount(target);

        // ─── STEP 6: Schedule intercept with 3-second veto window ────────────
        scheduleInterceptWithVeto(target, salvoCount);
    }

    /**
     * Implements the 3-second Veto Window (Asynchronous Veto Pattern).
     *
     * 1. Publishes INTERCEPT_INTENT to Kafka (UI shows countdown).
     * 2. Schedules actual SAM launch after 3 seconds.
     * 3. If human commander vetoes in < 3 seconds, cancel the scheduled task.
     */
    private void scheduleInterceptWithVeto(EdgeTarget target, int salvoCount) {
        String intentId = "EDGE-INTENT-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        target.setLocalLocked(true);
        target.setEngagementDecision("INTERCEPT_PENDING_VETO");

        // Publish intent to Kafka → WebSocket Gateway → UI countdown
        publishInterceptIntent(intentId, target, salvoCount);

        // Schedule actual SAM fire after 3-second veto window
        ScheduledFuture<?> fireMission = vetoScheduler.schedule(() -> {
            pendingIntents.remove(intentId);
            executeSAMLaunch(intentId, target, salvoCount);
        }, 3, TimeUnit.SECONDS);

        pendingIntents.put(intentId, fireMission);
        log.warn("[{}] ⚠️ INTERCEPT INTENT: {} → {} [{}x SAMs]. Veto window: 3s. Intent={}",
                nodeId, target.getTargetType(), target.getTargetId(), salvoCount, intentId);
    }

    private void executeSAMLaunch(String intentId, EdgeTarget target, int salvoCount) {
        log.error("[{}] 💥 FIRING {} SAM(s) at {} [{}] (Veto window expired)",
                nodeId, salvoCount, target.getTargetId(), target.getTargetType());

        for (int i = 0; i < salvoCount; i++) {
            scannerService.decrementSAM();
        }
        target.setLocalIntercepted(true);
        target.setEngagementDecision("SAM_FIRED_x" + salvoCount);

        // Simulate intercept outcome
        double pSuccess = 1 - Math.pow(1 - SINGLE_SHOT_P.getOrDefault(target.getThreatLevel(), 0.5), salvoCount);
        boolean destroyed = random.nextDouble() < pSuccess;

        Map<String, Object> combatEvent = new HashMap<>();
        combatEvent.put("eventType", destroyed ? "ENEMY_DESTROYED" : "INTERCEPTION_FAILED");
        combatEvent.put("enemyId", target.getTargetId());
        combatEvent.put("enemyType", target.getTargetType());
        combatEvent.put("sourceNodeId", nodeId);
        combatEvent.put("salvoCount", salvoCount);
        combatEvent.put("interceptProbability", String.format("%.1f%%", pSuccess * 100));
        combatEvent.put("success", destroyed);
        combatEvent.put("timestamp", Instant.now().toString());

        kafkaTemplate.send("combat-events", target.getTargetId(), combatEvent);

        if (destroyed) {
            target.setEngagementDecision("DESTROYED");
            scannerService.trackedTargets.remove(target.getTargetId());
            log.info("[{}] ✅ TARGET DESTROYED: {} (P={:.1f}%)", nodeId, target.getTargetId(), pSuccess * 100);
        } else {
            log.warn("[{}] ❌ INTERCEPT FAILED: {} survived! Escalating to Central.", nodeId, target.getTargetId());
            publishEscalationAlert(target, "LOCAL_INTERCEPT_FAILED");
        }
    }

    /**
     * Called by EdgeController when commander clicks "ABORT" on the UI.
     */
    public boolean vetoIntercept(String intentId) {
        ScheduledFuture<?> task = pendingIntents.remove(intentId);
        if (task != null && task.cancel(false)) {
            // Find the target that was locked and unlock it
            scannerService.trackedTargets.values().stream()
                .filter(t -> t.getEngagementDecision().contains("PENDING_VETO"))
                .findFirst()
                .ifPresent(t -> {
                    t.setLocalLocked(false);
                    t.setEngagementDecision("VETO_ABORTED_BY_COMMANDER");
                    log.info("[{}] 🛑 VETO SUCCESSFUL by Commander for intent {}", nodeId, intentId);
                });
            return true;
        }
        log.warn("[{}] ❌ VETO FAILED - SAM may have already launched for intent {}", nodeId, intentId);
        return false;
    }

    // ─── Probability Aggregation (Salvo Count Calculation) ────────────────────
    private int calculateSalvoCount(EdgeTarget target) {
        double pSingle = SINGLE_SHOT_P.getOrDefault(target.getThreatLevel(), 0.5);
        // For CRITICAL/HIGH targets: boost probability to at least 75%
        double targetProbability = "CRITICAL".equals(target.getThreatLevel()) ? 0.85
                                 : "HIGH".equals(target.getThreatLevel()) ? 0.75 : 0.60;

        // Formula: N = ceil(log(1 - targetProb) / log(1 - pSingle))
        if (pSingle >= targetProbability) return 1;
        int n = (int) Math.ceil(Math.log(1 - targetProbability) / Math.log(1 - pSingle));
        return Math.min(n, scannerService.getAvailableSAMs());
    }

    // ─── Helpers ──────────────────────────────────────────────────────────────
    private String readCentralAdvice(String targetId) {
        try {
            return redisTemplate.opsForValue().get("central-advice:" + targetId);
        } catch (Exception e) {
            // Redis unreachable - fallback to autonomous mode
            log.debug("[{}] Redis unreachable. Falling back to autonomous mode for {}.", nodeId, targetId);
            return null;
        }
    }

    private boolean isHoldDirective(String advice) {
        return advice != null && (
            advice.equals("TARGET_LOCKED_BY_AIR") ||
            advice.equals("TARGET_LOCKED_BY_MISSILE") ||
            advice.equals("HOLD_ALL_FIRE")
        );
    }

    private boolean isLowPriorityTarget(EdgeTarget t) {
        return "LOW".equals(t.getThreatLevel()) || "MEDIUM".equals(t.getThreatLevel());
    }

    private boolean isNearPointOfNoReturn(EdgeTarget t, double currentDist) {
        // Point of no return = 25% of defense radius remaining
        return currentDist <= defenseRadius * 0.25;
    }

    private void publishInterceptIntent(String intentId, EdgeTarget target, int salvoCount) {
        Map<String, Object> intent = new HashMap<>();
        intent.put("eventType", "INTERCEPT_INTENT");
        intent.put("intentId", intentId);
        intent.put("enemyId", target.getTargetId());
        intent.put("enemyType", target.getTargetType());
        intent.put("threatLevel", target.getThreatLevel());
        intent.put("threatScore", target.getThreatScore());
        intent.put("sourceNodeId", nodeId);
        intent.put("salvoCount", salvoCount);
        intent.put("vetoWindowSeconds", 3);
        intent.put("timestamp", Instant.now().toString());
        kafkaTemplate.send("combat-events", intentId, intent);
    }

    private void publishEscalationAlert(EdgeTarget target, String reason) {
        Map<String, Object> alert = new HashMap<>();
        alert.put("eventType", "EDGE_ESCALATION");
        alert.put("enemyId", target.getTargetId());
        alert.put("reason", reason);
        alert.put("threatLevel", target.getThreatLevel());
        alert.put("threatScore", target.getThreatScore());
        alert.put("latitude", target.getLatitude());
        alert.put("longitude", target.getLongitude());
        alert.put("sourceNodeId", nodeId);
        alert.put("timestamp", Instant.now().toString());
        kafkaTemplate.send("radar-detections", target.getTargetId(), alert);
        log.warn("[{}] 📡 Escalated {} to Central Command. Reason: {}", nodeId, target.getTargetId(), reason);
    }
}
