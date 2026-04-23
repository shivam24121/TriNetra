package com.trinetra.backend.repository;

import com.trinetra.backend.entity.Mission;
import com.trinetra.backend.entity.MissionStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface MissionRepository extends JpaRepository<Mission, UUID> {
    List<Mission> findByStatus(MissionStatus status);
    List<Mission> findByAssignedAircraftId(String aircraftId);
    List<Mission> findByTargetEnemyId(String enemyId);
}
