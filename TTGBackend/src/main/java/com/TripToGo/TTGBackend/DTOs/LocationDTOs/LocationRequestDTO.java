package com.TripToGo.TTGBackend.DTOs.LocationDTOs;

import java.math.BigDecimal;
import java.util.List;

public record LocationRequestDTO(String name, Address address, String description, List<String> tagCodes,
        Double latitude, Double longitude, BigDecimal estimatedCostPhp) {
    public record Address(String country, String province, String city, String barangay) {}
}
