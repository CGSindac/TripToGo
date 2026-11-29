package com.TripToGo.TTGBackend.Repositories;

import java.util.Optional;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import com.TripToGo.TTGBackend.Models.Trip;

public interface TripRepository extends JpaRepository<Trip, Integer> {
    Optional<Trip> findFirstByUserIdOrderByTripIdDesc(int userId);
    Page<Trip> findByUserIdOrderByTripIdDesc(int userId, Pageable page);
}
