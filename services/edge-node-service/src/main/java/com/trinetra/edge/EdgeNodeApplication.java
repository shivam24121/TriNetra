package com.trinetra.edge;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

/**
 * TRINETRA Edge Node Simulation Service
 *
 * Represents an autonomous border radar + SAM installation operating at the
 * "edge" of the network. This service demonstrates the Federated Edge-to-Center
 * hybrid architecture:
 *
 *   EDGE ROLE (Autonomous, AP):
 *     - Simulates local radar sweeps every 500ms
 *     - Performs close-in point-defense against locally-range threats
 *     - Reads central directives from Redis to avoid double-allocation
 *     - Publishes local intercept events back to central Kafka
 *
 *   CENTRAL COORDINATION (Non-blocking):
 *     - Receives downward intel (target lock notices, AWACS vectors)
 *     - Forwards out-of-range threats to central raw-radar-detections queue
 *
 * CAP Profile: AP (Availability > Consistency)
 * If central Redis is unreachable, the edge falls back to 100% autonomous mode.
 */
@SpringBootApplication
@EnableScheduling
public class EdgeNodeApplication {
    public static void main(String[] args) {
        SpringApplication.run(EdgeNodeApplication.class, args);
    }
}
