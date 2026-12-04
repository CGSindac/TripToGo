package com.TripToGo.TTGBackend.Components;

import java.util.List;
import java.util.Set;

import org.springframework.stereotype.Component;

import com.TripToGo.TTGBackend.Models.Trip;
import com.TripToGo.TTGBackend.Services.TripService.SavedTrip;

@Component
public class TripResponseMapper implements ResponseMapper<Trip, SavedTrip> {
    @Override
    public SavedTrip toDTO(Trip trip) {
        return new SavedTrip(
                trip.getTripId(),
                trip.getName(),
                trip.getStartDate(),
                trip.getEndDate(),
                trip.getBudgetPhp(),
                trip.getEstimatedCostPhp(),
                trip.getCreatedAt(),
                Set.copyOf(trip.getTagCodes()),
                List.copyOf(trip.getStops()));
    }
}
