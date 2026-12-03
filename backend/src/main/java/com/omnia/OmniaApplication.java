package com.omnia;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@EnableScheduling
@SpringBootApplication
public class OmniaApplication {

    public static void main(String[] args) {
        SpringApplication.run(OmniaApplication.class, args);
    }
}
