package com.trinetra.edge.model;

import lombok.Builder;
import lombok.Data;

import java.time.Instant;

/**
 * Represents a radar-detected hostile object tracked locally by this edge node.
 *
 * Fields include both raw sensor data and computed values
 * (threat score, age, local-lock status, central directive status).
 */
@Data
@Builder
public class EdgeTarget {

    // ─── Identity ─────────────────────────────────────────────────────────────
    private String targetId;
    private String targetType;        // F-16 | JF-17 | DRONE | BALLISTIC | UNKNOWN

    // ─── Raw Sensor Data ──────────────────────────────────────────────────────
    private double latitude;
    private double longitude;
    private double altitude;          // feet
    private double speedKnots;
    private double headingDeg;
    private double heatSignature;     // 0-100 (infrared intensity level)

    // ─── Computed Threat Score ────────────────────────────────────────────────
    private double threatScore;       // 0-100 weighted composite score
    private String threatLevel;       // CRITICAL | HIGH | MEDIUM | LOW

    // ─── Temporal State ───────────────────────────────────────────────────────
    private Instant firstDetectedAt;  // When this edge node first saw the target
    private Instant lastSeenAt;       // Last radar ping timestamp
    private long agingSeconds;        // How long in airspace – escalates threat

    // ─── Local Defense State ──────────────────────────────────────────────────
    private boolean localLocked;      // Local SAM battery has acquired this target
    private boolean localIntercepted; // Local SAM fired and tracking to impact
    private boolean outOfRange;       // Beyond local radar engagement boundary

    // ─── Central Command Directive State ──────────────────────────────────────
    private boolean centralLocked;    // Central command has scrambled an asset to this target
    private String centralAssetId;    // Which central asset (jet/missile) is handling it
    private String centralDirective;  // HOLD_FIRE | TRACK_ONLY | CLEARED_TO_ENGAGE
    private Instant directiveReceivedAt;

    // ─── Computed Engagement Decision ─────────────────────────────────────────
    private String engagementDecision; // LOCAL_SAM | FORWARDED_TO_CENTRAL | HOLDING | DESTROYED
}
