package com.trinetra.edge.model;

import lombok.Builder;
import lombok.Data;

import java.time.Instant;

/**
 * Represents a downward intelligence directive pushed from Central Command
 * to this Edge Node via Redis Pub/Sub or Kafka.
 *
 * Types of directives Central Command may send:
 *
 *   TARGET_LOCKED_BY_AIR   - A fighter jet from central has locked this target.
 *                            Edge node should hold fire and save SAM ammo.
 *   TARGET_LOCKED_BY_MISSILE - A BrahMos or AAM missile is already in flight.
 *                             Edge should hold fire.
 *   CLEARED_TO_ENGAGE      - Central grants edge autonomous engagement authority.
 *   HOLD_ALL_FIRE          - Emergency broadcast. Stop all local engagements.
 *   AWACS_TRACK_VECTOR     - AWACS aircraft found a target behind radar shadow.
 *                            Edge receives coordinates of non-visible threat.
 *   THREAT_RECLASSIFIED    - Central AI updated the threat level of a target.
 *   TARGET_DESTROYED       - Central confirmed destruction. Remove from local tracking.
 */
@Data
@Builder
public class CentralDirective {

    private String directiveId;
    private String directiveType;   // One of the types above
    private String targetId;        // Which enemy this applies to

    // Asset info (who is handling it centrally)
    private String handlingAssetId;
    private String handlingAssetType;  // FIGHTER | MISSILE | AWACS

    // For AWACS_TRACK_VECTOR: provides coordinates of shadow target
    private Double shadowTargetLat;
    private Double shadowTargetLng;
    private Double shadowTargetAlt;
    private Double shadowTargetSpeed;
    private Double shadowTargetHeading;

    // For THREAT_RECLASSIFIED: updated threat level
    private String updatedThreatLevel;
    private Double updatedThreatScore;

    // Metadata
    private String issuedByNode;        // Which central node issued this
    private Instant issuedAt;
    private Instant expiresAt;          // Directives have a TTL - stale directives are ignored
    private String priority;            // EMERGENCY | HIGH | NORMAL
}
