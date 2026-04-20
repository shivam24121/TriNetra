package com.trinetra.ai;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class AiPredictionServiceApplication {
    public static void main(String[] args) {
        SpringApplication.run(AiPredictionServiceApplication.class, args);
    }
}
