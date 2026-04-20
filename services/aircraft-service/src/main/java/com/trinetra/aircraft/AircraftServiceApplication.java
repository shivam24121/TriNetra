package com.trinetra.aircraft;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class AircraftServiceApplication {
    public static void main(String[] args) {
        SpringApplication.run(AircraftServiceApplication.class, args);
    }
}
