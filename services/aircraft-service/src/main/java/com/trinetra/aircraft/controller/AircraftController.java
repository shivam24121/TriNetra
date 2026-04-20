package com.trinetra.aircraft.controller;

import com.trinetra.aircraft.cache.RedisAircraftCache;
import com.trinetra.aircraft.entity.Aircraft;
import com.trinetra.aircraft.service.AircraftService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/aircraft")
@RequiredArgsConstructor
@CrossOrigin(origins = "*")
public class AircraftController {

    private final AircraftService aircraftService;
    private final RedisAircraftCache redisCache;

    @GetMapping
    public ResponseEntity<List<Aircraft>> getAllAircraft() {
        return ResponseEntity.ok(aircraftService.getAllAircraft());
    }

    @GetMapping("/{id}")
    public ResponseEntity<Aircraft> getById(@PathVariable UUID id) {
        return ResponseEntity.ok(aircraftService.getById(id));
    }

    @PostMapping
    public ResponseEntity<Aircraft> create(@RequestBody Aircraft aircraft) {
        return ResponseEntity.ok(aircraftService.save(aircraft));
    }

    @GetMapping("/positions/live")
    public ResponseEntity<List<Map<Object, Object>>> getLivePositions() {
        // Returns positions from Redis cache (low latency)
        return ResponseEntity.ok(redisCache.getAllAircraftPositions());
    }
}
