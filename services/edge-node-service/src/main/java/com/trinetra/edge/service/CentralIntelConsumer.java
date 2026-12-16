package com.trinetra.edge.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.trinetra.edge.model.CentralDirective;
import com.trinetra.edge.model.EdgeTarget;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.Map;
import java.util.concurrent.TimeUnit;

/**
 * CentralIntelConsumer receives downward intelligence from Central Command.
 *
 * This is the "Central-to-Edge" feedback channel.
 *
 * It consumes two Kafka topics:
 *
 *   1. "central-directives" - Explicit commands: Hold Fire, Target Locked by Air, etc.
 *   2. "combat-events"      - Central combat outcomes: ENEMY_DESTROYED, so edge can
 *                             stop tracking a target that central already destroyed.
 *
 * Redis is used as the local advisory cache:
 *   Key: "central-advice:{targetId}" -> directive type string
 *   TTL: 30 seconds (stale directives are auto-expired, triggering autonomous mode)
 *
 * CRITICAL DESIGN PRINCIPLE (Non-Blocking Advisory):
 *   If this consumer cannot reach Redis or Kafka, the LocalDefenseEngine
 *   falls back to 100% autonomous mode.  Central advice is OPPORTUNISTIC,
 *   never a hard dependency.
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class CentralIntelConsumer {

    private final EdgeScannerService scannerService;
    private final StringRedisTemplate redisTemplate;
    private final ObjectMapper objectMapper;

    // ─── Consume central tactical directives ─────────────────────────────────
    @KafkaListener(
        topics = "central-directives",
        groupId = "edge-node-intel-group",
        containerFactory = "kafkaListenerContainerFactory"
    )
    public void onCentralDirective(Map<String, Object> rawDirective) {
        try {
            String targetId = rawDirective.get("targetId").toString();
            String directiveType = rawDirective.get("directiveType").toString();
            String handlingAsset = rawDirective.getOrDefault("handlingAssetId", "CENTRAL").toString();
            String priority = rawDirective.getOrDefault("priority", "NORMAL").toString();

            log.info("[INTEL RECEIVED] Directive={} | Target={} | Asset={} | Priority={}",
                    directiveType, targetId, handlingAsset, priority);

            // Cache the directive in local Redis with a 30-second TTL
            // If we don't hear from central for 30s, we auto-expire and act autonomously
            String redisKey = "central-advice:" + targetId;
            redisTemplate.opsForValue().set(redisKey, directiveType, 30, TimeUnit.SECONDS);

            // Apply directive to local tracked target
            EdgeTarget localTarget = scannerService.trackedTargets.get(targetId);
            if (localTarget != null) {
                applyDirective(localTarget, directiveType, handlingAsset, rawDirective);
            }

            // Handle emergency broadcast - affects ALL targets
            if ("HOLD_ALL_FIRE".equals(directiveType)) {
                log.warn("🚨 [EMERGENCY] HOLD ALL FIRE received from Central Command. Suspending all autonomous engagements.");
                scannerService.trackedTargets.values().forEach(t -> {
                    t.setCentralDirective("HOLD_ALL_FIRE");
                    t.setEngagementDecision("HOLDING");
                });
                redisTemplate.opsForValue().set("edge:hold-all-fire", "true", 60, TimeUnit.SECONDS);
            }

        } catch (Exception e) {
            log.error("[INTEL ERROR] Failed to process central directive: {}", e.getMessage());
        }
    }

    // ─── Consume central combat outcomes ─────────────────────────────────────
    @KafkaListener(
        topics = "combat-events",
        groupId = "edge-node-combat-group",
        containerFactory = "kafkaListenerContainerFactory"
    )
    public void onCombatEvent(Map<String, Object> event) {
        try {
            String eventType = event.get("eventType") != null
                    ? event.get("eventType").toString() : "";
            String enemyId = event.getOrDefault("enemyId", "").toString();

            if ("ENEMY_DESTROYED".equals(eventType) && !enemyId.isEmpty()) {
                // Central confirmed target destroyed - remove from local tracking
                EdgeTarget removed = scannerService.trackedTargets.remove(enemyId);
                if (removed != null) {
                    log.info("[COMBAT SYNC] 💥 Central confirmed destruction of {} (was tracked locally as {})",
                            enemyId, removed.getTargetType());
                }
                // Clean up Redis advisory
                redisTemplate.delete("central-advice:" + enemyId);
            }

            if ("MISSILE_LAUNCH".equals(eventType) && !enemyId.isEmpty()) {
                // Central launched something at this target - mark locally
                EdgeTarget t = scannerService.trackedTargets.get(enemyId);
                if (t != null) {
                    t.setCentralDirective("TARGET_LOCKED_BY_MISSILE");
                    t.setEngagementDecision("HOLDING - CENTRAL MISSILE INBOUND");
                    log.info("[COMBAT SYNC] Central missile in flight to {}. Local SAMs standing down.", enemyId);
                }
            }

        } catch (Exception e) {
            log.error("[COMBAT SYNC ERROR] {}", e.getMessage());
        }
    }

    // ─── Directive Application Logic ──────────────────────────────────────────
    private void applyDirective(EdgeTarget target, String directiveType,
                                 String handlingAsset, Map<String, Object> raw) {
        target.setCentralDirective(directiveType);
        target.setCentralAssetId(handlingAsset);
        target.setDirectiveReceivedAt(Instant.now());
        target.setCentralLocked(true);

        switch (directiveType) {
            case "TARGET_LOCKED_BY_AIR" -> {
                target.setEngagementDecision("HOLDING - JET INBOUND");
                log.info("🛩 [DECONFLICT] {} is handled by central fighter {}. SAM standing down.",
                        target.getTargetId(), handlingAsset);
            }
            case "TARGET_LOCKED_BY_MISSILE" -> {
                target.setEngagementDecision("HOLDING - MISSILE INBOUND");
                log.info("🚀 [DECONFLICT] {} is handled by central missile {}. SAM standing down.",
                        target.getTargetId(), handlingAsset);
            }
            case "CLEARED_TO_ENGAGE" -> {
                target.setCentralLocked(false);
                target.setEngagementDecision("AUTONOMOUS_FIRE_CLEARED");
                log.info("🟢 [CLEARED] Central cleared local autonomous engagement for {}.", target.getTargetId());
            }
            case "AWACS_TRACK_VECTOR" -> {
                // AWACS found a target our local radar couldn't see - inject it into tracker
                if (raw.containsKey("shadowTargetLat")) {
                    double awLat = Double.parseDouble(raw.get("shadowTargetLat").toString());
                    double awLng = Double.parseDouble(raw.get("shadowTargetLng").toString());
                    target.setLatitude(awLat);
                    target.setLongitude(awLng);
                    log.info("📡 [AWACS] Received shadow track vector for {}. Updated position to ({}, {}).",
                            target.getTargetId(), awLat, awLng);
                }
            }
            case "THREAT_RECLASSIFIED" -> {
                if (raw.containsKey("updatedThreatLevel")) {
                    String newLevel = raw.get("updatedThreatLevel").toString();
                    target.setThreatLevel(newLevel);
                    log.info("🔄 [RECLASSIFY] {} reclassified to {} by Central AI.", target.getTargetId(), newLevel);
                }
            }
            case "TARGET_DESTROYED" -> {
                target.setEngagementDecision("DESTROYED");
                scannerService.trackedTargets.remove(target.getTargetId());
                log.info("💥 [DESTROYED] Central confirmed {} destroyed. Removed from edge tracker.", target.getTargetId());
            }
            default -> log.debug("[INTEL] Unknown directive type: {}", directiveType);
        }
    }
}
