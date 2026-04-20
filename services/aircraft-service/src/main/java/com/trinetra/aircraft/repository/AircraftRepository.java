package com.trinetra.aircraft.repository;

import com.trinetra.aircraft.entity.Aircraft;
import com.trinetra.aircraft.entity.AircraftStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface AircraftRepository extends JpaRepository<Aircraft, UUID> {
    Optional<Aircraft> findByCallSign(String callSign);
    List<Aircraft> findByStatus(AircraftStatus status);
    List<Aircraft> findByStatusNot(AircraftStatus status);
}
