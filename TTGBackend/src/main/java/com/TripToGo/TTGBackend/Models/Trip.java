package com.TripToGo.TTGBackend.Models;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Embeddable;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OrderColumn;
import jakarta.persistence.Table;

@Entity
@Table(name = "trips")
public class Trip {
    @Embeddable
    public record Stop(Integer locationId, String name, int visitDay, BigDecimal estimatedCostPhp) {}

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Integer tripId;
    private int userId;
    private String name;
    private LocalDate startDate;
    private LocalDate endDate;
    private BigDecimal budgetPhp;
    private BigDecimal estimatedCostPhp;
    private Instant createdAt;
    private Instant cancelledAt;

    @ElementCollection
    @CollectionTable(name = "trip_tags", joinColumns = @JoinColumn(name = "trip_id"))
    @Column(name = "tag_code")
    private Set<String> tagCodes = new HashSet<>();

    @ElementCollection
    @CollectionTable(name = "trip_stops", joinColumns = @JoinColumn(name = "trip_id"))
    @OrderColumn(name = "stop_index")
    private List<Stop> stops = new ArrayList<>();

    protected Trip() {}

    public Trip(int userId, String name, LocalDate startDate, LocalDate endDate, BigDecimal budgetPhp,
            BigDecimal estimatedCostPhp, Set<String> tagCodes, List<Stop> stops) {
        this.userId = userId;
        this.name = name;
        this.startDate = startDate;
        this.endDate = endDate;
        this.budgetPhp = budgetPhp;
        this.estimatedCostPhp = estimatedCostPhp;
        this.createdAt = Instant.now();
        this.tagCodes.addAll(tagCodes);
        this.stops.addAll(stops);
    }

    public Integer getTripId() { return tripId; }
    public String getName() { return name; }
    public LocalDate getStartDate() { return startDate; }
    public LocalDate getEndDate() { return endDate; }
    public BigDecimal getBudgetPhp() { return budgetPhp; }
    public BigDecimal getEstimatedCostPhp() { return estimatedCostPhp; }
    public Instant getCreatedAt() { return createdAt; }
    public Set<String> getTagCodes() { return tagCodes; }
    public List<Stop> getStops() { return stops; }
}
