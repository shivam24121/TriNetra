package com.trinetra.backend.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.trinetra.backend.entity.Mission;
import com.trinetra.backend.entity.MissionStatus;
import com.trinetra.backend.entity.MissionType;
import com.trinetra.backend.kafka.MissionEventProducer;
import com.trinetra.backend.repository.MissionRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.TimeUnit;

@Service
@RequiredArgsConstructor
@Slf4j
public class MissionService {

    private final MissionRepository missionRepository;
    private final MissionEventProducer eventProducer;
    private final StringRedisTemplate redisTemplate;
    private final ObjectMapper objectMapper;

    public Mission createMission(String aircraftId, String enemyId, MissionType type) {
        Mission mission = Mission.builder()
                .missionType(type)
                .assignedAircraftId(aircraftId)
                .targetEnemyId(enemyId)
                .status(MissionStatus.ACTIVE)
                .startTime(Instant.now())
                .build();

        mission = missionRepository.save(mission);
        cacheMission(mission);
        eventProducer.publishMissionEvent("MISSION_CREATED", mission);

        log.info("Mission created: {} assigned aircraft {} → enemy {}", mission.getId(), aircraftId, enemyId);
        return mission;
    }

    public void handleCombatResult(String aircraftId, String enemyId, boolean success) {
        List<Mission> missions = missionRepository.findByAssignedAircraftId(aircraftId)
                .stream()
                .filter(m -> m.getStatus() == MissionStatus.ACTIVE)
                .toList();

        for (Mission mission : missions) {
            mission.setStatus(success ? MissionStatus.COMPLETED : MissionStatus.FAILED);
            mission.setEndTime(Instant.now());
            missionRepository.save(mission);
            removeMissionFromCache(mission.getId());
            eventProducer.publishMissionEvent(
                    success ? "MISSION_COMPLETED" : "MISSION_FAILED", mission);
        }
    }

    public List<Mission> getActiveMissions() {
        return missionRepository.findByStatus(MissionStatus.ACTIVE);
    }

    public List<Mission> getAllMissions() {
        return missionRepository.findAll();
    }

    private void cacheMission(Mission mission) {
        try {
            String key = "mission:" + mission.getId();
            redisTemplate.opsForValue().set(key, objectMapper.writeValueAsString(mission));
            redisTemplate.expire(key, 300, TimeUnit.SECONDS);
            redisTemplate.opsForSet().add("missions:active", mission.getId().toString());
        } catch (Exception e) {
            log.warn("Failed to cache mission: {}", e.getMessage());
        }
    }

    private void removeMissionFromCache(UUID missionId) {
        redisTemplate.opsForSet().remove("missions:active", missionId.toString());
        redisTemplate.delete("mission:" + missionId);
    }
}
