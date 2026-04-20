package com.trinetra.aircraft.service;

import com.trinetra.aircraft.entity.Aircraft;
import com.trinetra.aircraft.entity.AircraftStatus;
import com.trinetra.aircraft.entity.AircraftType;
import com.trinetra.aircraft.repository.AircraftRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Random;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
public class AircraftService implements CommandLineRunner {

    private final AircraftRepository aircraftRepository;
    private final Random random = new Random();

    // ─── Seeded base in Indian airspace (India sub-continent) ──────────────────
    private static final double BASE_LAT = 20.5937;
    private static final double BASE_LNG = 78.9629;

    @Override
    public void run(String... args) {
        if (aircraftRepository.count() == 0) {
            seedAircraft();
        }
    }

    private void seedAircraft() {
        String[] callSigns = {
                "VAJRA-01", "VAJRA-02", "AGNI-01", "AGNI-02", "AGNI-03",
                "TEJAS-01", "TEJAS-02", "TEJAS-03", "HAWK-01", "HAWK-02",
                "SUKHOI-01", "SUKHOI-02", "MIGS-01", "MIGS-02", "DRDO-01",
                "AWACS-01", "RAPTOR-01", "STRIKE-01", "STRIKE-02", "ESCORT-01"
        };

        AircraftType[] types = AircraftType.values();

        for (int i = 0; i < callSigns.length; i++) {
            Aircraft aircraft = Aircraft.builder()
                    .callSign(callSigns[i])
                    .type(types[i % types.length])
                    .status(AircraftStatus.PATROLLING)
                    .fuelLevel(70 + random.nextDouble() * 30)
                    .speed(300 + random.nextDouble() * 500)
                    .altitude(20000 + random.nextDouble() * 30000)
                    .latitude(BASE_LAT + (random.nextDouble() - 0.5) * 10)
                    .longitude(BASE_LNG + (random.nextDouble() - 0.5) * 10)
                    .heading(random.nextDouble() * 360)
                    .build();
            aircraftRepository.save(aircraft);
        }
        log.info("Seeded {} friendly aircraft", callSigns.length);
    }

    public List<Aircraft> getAllAircraft() {
        return aircraftRepository.findAll();
    }

    public Aircraft getById(UUID id) {
        return aircraftRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Aircraft not found: " + id));
    }

    public Aircraft save(Aircraft aircraft) {
        return aircraftRepository.save(aircraft);
    }

    public void updateStatus(UUID id, AircraftStatus status) {
        Aircraft aircraft = getById(id);
        aircraft.setStatus(status);
        aircraftRepository.save(aircraft);
    }
}
