package com.trinetra.backend.repository;

import com.trinetra.backend.entity.EnemyAircraft;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface EnemyRepository extends JpaRepository<EnemyAircraft, UUID> {
    List<EnemyAircraft> findByActiveTrue();
    long countByActiveTrue();
}
