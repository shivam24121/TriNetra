package com.trinetra.backend.entity;

import jakarta.persistence.*;
import lombok.*;

import java.util.UUID;

@Entity
@Table(name = "enemy_aircraft")
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class EnemyAircraft {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private EnemyType type;

    @Column(nullable = false)
    private double speed;       // knots

    @Column(nullable = false)
    private double direction;   // heading in degrees (0-360)

    @Column(nullable = false)
    private double latitude;

    @Column(nullable = false)
    private double longitude;

    @Column(nullable = false)
    private double altitude;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private ThreatLevel threatLevel;

    @Column(nullable = false)
    private boolean active;
}
