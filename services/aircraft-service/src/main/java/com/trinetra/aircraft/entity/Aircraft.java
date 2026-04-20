package com.trinetra.aircraft.entity;

import jakarta.persistence.*;
import lombok.*;

import java.util.UUID;

@Entity
@Table(name = "aircraft")
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Aircraft {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(nullable = false, unique = true)
    private String callSign;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private AircraftType type;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private AircraftStatus status;

    @Column(nullable = false)
    private double fuelLevel;       // 0.0 - 100.0 percent

    @Column(nullable = false)
    private double speed;           // knots

    @Column(nullable = false)
    private double altitude;        // feet MSL

    @Column(nullable = false)
    private double latitude;

    @Column(nullable = false)
    private double longitude;

    @Column(nullable = false)
    private double heading;         // degrees 0-360
}
