package com.trinetra.simulation.kafka;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.trinetra.simulation.model.SimAircraft;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.Map;

/**
 * Publishes aircraft telemetry events to the aircraft-telemetry Kafka topic.
 * Consumed by: Aircraft Service (Redis update), WebSocket Gateway (broadcast)
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class AircraftTelemetryProducer {

    private static final String TOPIC = "aircraft-telemetry";
    private final KafkaTemplate<String, Object> kafkaTemplate;

    public void publishTelemetry(SimAircraft aircraft) {
        Map<String, Object> event = Map.of(
                "aircraftId", aircraft.getId().toString(),
                "callSign", aircraft.getCallSign(),
                "latitude", aircraft.getLatitude(),
                "longitude", aircraft.getLongitude(),
                "speed", aircraft.getSpeed(),
                "altitude", aircraft.getAltitude(),
                "heading", aircraft.getHeading(),
                "fuelLevel", aircraft.getFuelLevel(),
                "status", aircraft.getStatus(),
                "type", aircraft.getType(),
                "timestamp", Instant.now().toString()
        );

        kafkaTemplate.send(TOPIC, aircraft.getId().toString(), event);
    }
}
