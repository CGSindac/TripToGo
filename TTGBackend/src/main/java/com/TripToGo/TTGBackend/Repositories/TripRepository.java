package com.TripToGo.TTGBackend.Repositories;

import java.time.Instant;
import java.util.Optional;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.TripToGo.TTGBackend.Models.Trip;

public interface TripRepository extends JpaRepository<Trip, Integer> {
    Optional<Trip> findFirstByUserIdAndCancelledAtIsNullOrderByTripIdDesc(int userId);
    Page<Trip> findByUserIdAndCancelledAtIsNullOrderByTripIdDesc(int userId, Pageable page);

    @Modifying
    @Query("""
            update Trip t set t.cancelledAt = coalesce(t.cancelledAt, :cancelledAt)
            where t.tripId = :tripId and t.userId = :userId
            """)
    int cancel(@Param("tripId") int tripId, @Param("userId") int userId, @Param("cancelledAt") Instant cancelledAt);
}
