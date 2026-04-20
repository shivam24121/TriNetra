package com.trinetra.mission.kafka;

import com.trinetra.mission.entity.Mission;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
@RequiredArgsConstructor
@Slf4j
public class MissionEventProducer {

    private static final String TOPIC = "mission-events";
    private final KafkaTemplate<String, Object> kafkaTemplate;

    public void publishMissionEvent(String eventType, Mission mission) {
        Map<String, Object> event = Map.of(
                "eventType", eventType,
                "missionId", mission.getId().toString(),
                "missionType", mission.getMissionType().name(),
                "aircraftId", mission.getAssignedAircraftId(),
                "enemyId", mission.getTargetEnemyId() != null ? mission.getTargetEnemyId() : "",
                "status", mission.getStatus().name(),
                "timestamp", System.currentTimeMillis()
        );

        kafkaTemplate.send(TOPIC, mission.getId().toString(), event);
        log.info("Mission event published: {} for mission {}", eventType, mission.getId());
    }
}
