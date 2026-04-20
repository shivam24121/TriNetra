package com.trinetra.simulation.controller;

import com.trinetra.simulation.engine.SimulationEngine;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/simulation")
@RequiredArgsConstructor
@CrossOrigin(origins = "*")
public class SimulationController {

    private final SimulationEngine engine;

    @GetMapping("/status")
    public ResponseEntity<Map<String, Object>> getStatus() {
        return ResponseEntity.ok(Map.of(
                "service", "simulation-service",
                "status", "RUNNING",
                "friendlyAircraft", engine.getFriendlyCount(),
                "enemyAircraft", engine.getEnemyCount()
        ));
    }
}
