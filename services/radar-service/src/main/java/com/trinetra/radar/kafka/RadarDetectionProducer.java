package com.trinetra.radar.kafka;

import com.trinetra.radar.event.RadarDetectionEvent;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
@Slf4j
public class RadarDetectionProducer {

    private static final String TOPIC = "radar-detections";
    private final KafkaTemplate<String, RadarDetectionEvent> kafkaTemplate;

    public void publishDetection(RadarDetectionEvent event) {
        kafkaTemplate.send(TOPIC, event.getEnemyId().toString(), event)
                .whenComplete((result, ex) -> {
                    if (ex != null) {
                        log.error("Failed to publish radar detection for enemy {}: {}",
                                event.getEnemyId(), ex.getMessage());
                    } else {
                        log.debug("Published radar detection: enemy={}, threat={}",
                                event.getEnemyId(), event.getThreatLevel());
                    }
                });
    }
}
