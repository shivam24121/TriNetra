package com.trinetra.mission.controller;

import com.trinetra.mission.entity.Mission;
import com.trinetra.mission.entity.MissionType;
import com.trinetra.mission.service.MissionService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/missions")
@RequiredArgsConstructor
@CrossOrigin(origins = "*")
public class MissionController {

    private final MissionService missionService;

    @GetMapping
    public ResponseEntity<List<Mission>> getAllMissions() {
        return ResponseEntity.ok(missionService.getAllMissions());
    }

    @GetMapping("/active")
    public ResponseEntity<List<Mission>> getActiveMissions() {
        return ResponseEntity.ok(missionService.getActiveMissions());
    }

    @PostMapping("/assign")
    public ResponseEntity<Mission> assignMission(
            @RequestParam String aircraftId,
            @RequestParam String enemyId,
            @RequestParam(defaultValue = "INTERCEPT") MissionType missionType
    ) {
        return ResponseEntity.ok(missionService.createMission(aircraftId, enemyId, missionType));
    }

    @PostMapping("/combat-result")
    public ResponseEntity<Void> handleCombatResult(@RequestBody Map<String, Object> result) {
        String aircraftId = result.get("aircraftId").toString();
        String enemyId = result.get("enemyId").toString();
        boolean success = Boolean.parseBoolean(result.get("success").toString());
        missionService.handleCombatResult(aircraftId, enemyId, success);
        return ResponseEntity.ok().build();
    }
}
