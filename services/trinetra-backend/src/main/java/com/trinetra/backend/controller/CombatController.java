package com.trinetra.backend.controller;

import com.trinetra.backend.service.CombatSimulator;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/combat")
@RequiredArgsConstructor
@CrossOrigin(origins = "*")
public class CombatController {

    private final CombatSimulator combatSimulator;

    @PostMapping("/intercept")
    public ResponseEntity<Map<String, Object>> intercept(
            @RequestParam String aircraftId,
            @RequestParam String enemyId
    ) {
        return ResponseEntity.ok(combatSimulator.intercept(aircraftId, enemyId));
    }
}
