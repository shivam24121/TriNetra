package com.trinetra.backend.controller;

import com.trinetra.backend.kafka.RadarDetectionConsumer;
import com.trinetra.backend.model.EnemyThreat;
import com.trinetra.backend.model.TrajectoryPoint;
import com.trinetra.backend.service.TrajectoryPredictor;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/predictions")
@RequiredArgsConstructor
@CrossOrigin(origins = "*")
public class PredictionController {

    private final RadarDetectionConsumer consumer;
    private final TrajectoryPredictor predictor;

    @GetMapping("/threats")
    public ResponseEntity<List<EnemyThreat>> getPrioritizedThreats() {
        return ResponseEntity.ok(consumer.getPrioritizedThreats());
    }

    @GetMapping("/trajectory/{enemyId}")
    public ResponseEntity<List<TrajectoryPoint>> getTrajectory(
            @PathVariable String enemyId) {
        List<EnemyThreat> threats = consumer.getPrioritizedThreats();
        return threats.stream()
                .filter(t -> t.getEnemyId().toString().equals(enemyId))
                .findFirst()
                .map(threat -> ResponseEntity.ok(predictor.predict(threat)))
                .orElse(ResponseEntity.notFound().build());
    }
}
