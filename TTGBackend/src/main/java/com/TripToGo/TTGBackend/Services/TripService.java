package com.TripToGo.TTGBackend.Services;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import com.TripToGo.TTGBackend.Components.InputValidation;
import com.TripToGo.TTGBackend.Models.Location;
import com.TripToGo.TTGBackend.Models.Tag;
import com.TripToGo.TTGBackend.Models.Trip;
import com.TripToGo.TTGBackend.Repositories.LocationRepository;
import com.TripToGo.TTGBackend.Repositories.TripRepository;
import com.TripToGo.TTGBackend.Repositories.ReviewRepo.ReviewTagRepository;

@Service
public class TripService {
    private static final int STOPS_PER_DAY = 3;
    private static final int MAX_DAYS = 14;

    public record Plan(String name, LocalDate startDate, LocalDate endDate, BigDecimal budgetPhp, Set<String> tagCodes,
            Integer preferredLocationId) {}

    public record Approval(Plan plan, List<Trip.Stop> stops) {}

    private record ValidPlan(String name, LocalDate start, LocalDate end, long days, BigDecimal budget,
            Set<String> codes, List<Tag> tags) {}

    public record SavedTrip(Integer tripId, String name, LocalDate startDate, LocalDate endDate, BigDecimal budgetPhp,
            BigDecimal estimatedCostPhp, Instant createdAt, Set<String> tagCodes, List<Trip.Stop> stops) {
        static SavedTrip from(Trip trip) {
            return new SavedTrip(trip.getTripId(), trip.getName(), trip.getStartDate(), trip.getEndDate(), trip.getBudgetPhp(),
                    trip.getEstimatedCostPhp(), trip.getCreatedAt(),
                    Set.copyOf(trip.getTagCodes()), List.copyOf(trip.getStops()));
        }
    }

    private record Candidate(Location location, long matches) {}

    private final TripRepository trips;
    private final LocationRepository locations;
    private final ReviewTagRepository tags;

    public TripService(TripRepository trips, LocationRepository locations, ReviewTagRepository tags) {
        this.trips = trips;
        this.locations = locations;
        this.tags = tags;
    }

    @Transactional(readOnly = true)
    public Optional<SavedTrip> current(int userId) {
        return trips.findFirstByUserIdAndCancelledAtIsNullOrderByTripIdDesc(userId).map(SavedTrip::from);
    }

    @Transactional(readOnly = true)
    public Page<SavedTrip> saved(int userId, int page) {
        if (page < 0) throw badRequest("Page must be zero or greater.");
        return trips.findByUserIdAndCancelledAtIsNullOrderByTripIdDesc(userId, PageRequest.of(page, 20))
                .map(SavedTrip::from);
    }

    @Transactional
    public void cancel(int userId, int tripId) {
        if (trips.cancel(tripId, userId, Instant.now()) == 0) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Trip not found.");
        }
    }

    @Transactional
    public SavedTrip create(int userId, Plan plan) {
        ValidPlan validated = validatePlan(plan);
        return generateTrip(userId, validated, plan.preferredLocationId());
    }

    @Transactional
    public SavedTrip approve(int userId, Approval approval) {
        ValidPlan plan = validatePlan(approval.plan());
        List<Trip.Stop> requestedStops = approval.stops();
        if (requestedStops == null || requestedStops.isEmpty() || requestedStops.size() > plan.days() * STOPS_PER_DAY) {
            throw badRequest("Build a trip plan with stops before approving it.");
        }

        var places = locations.findTripCandidates().stream()
                .collect(Collectors.toMap(Location::getLocationID, place -> place));
        var stopsByDay = new HashMap<Integer, Set<Integer>>();
        List<Trip.Stop> stops = new ArrayList<>();
        BigDecimal total = BigDecimal.ZERO;
        for (Trip.Stop requested : requestedStops) {
            if (requested == null || requested.locationId() == null || requested.visitDay() < 1
                    || requested.visitDay() > plan.days()) {
                throw badRequest("Every stop must be assigned to a day in the trip.");
            }
            Set<Integer> dayStops = stopsByDay.computeIfAbsent(requested.visitDay(), day -> new HashSet<>());
            if (!dayStops.add(requested.locationId()) || dayStops.size() > STOPS_PER_DAY) {
                throw badRequest("Choose up to three different stops per day.");
            }
            Location place = places.get(requested.locationId());
            BigDecimal cost = place == null ? null : place.getEstimatedCostPhp();
            BigDecimal expectedCost = requested.estimatedCostPhp();
            boolean sameCost = cost == null ? expectedCost == null : expectedCost != null && cost.compareTo(expectedCost) == 0;
            if (place == null || !place.getLocName().equals(requested.name()) || !sameCost) {
                throw new ResponseStatusException(HttpStatus.CONFLICT,
                        "A planned stop changed. Build the trip plan again before approving it.");
            }
            if (cost == null && plan.budget() != null) {
                throw badRequest("Every stop needs an estimated cost when you set a budget.");
            }
            if (cost != null) total = total.add(cost);
            stops.add(new Trip.Stop(place.getLocationID(), place.getLocName(), requested.visitDay(), cost));
        }
        if (plan.budget() != null && total.compareTo(plan.budget()) > 0) {
            throw badRequest("The planned stops exceed your total budget. Build the trip plan again.");
        }
        return save(userId, plan, total, stops);
    }

    private ValidPlan validatePlan(Plan plan) {
        if (plan == null) throw badRequest("Enter your trip preferences.");
        String name = plan.name() == null ? "" : plan.name().strip();
        if (name.length() > 80) throw badRequest("Use 80 characters or fewer for the trip name.");
        if (name.isEmpty()) name = "Lipa City trip";

        LocalDate start = plan.startDate();
        LocalDate end = plan.endDate() == null ? start : plan.endDate();
        if (start == null && end != null) throw badRequest("Enter a start date before adding an end date.");
        long days = start == null ? 1 : ChronoUnit.DAYS.between(start, end) + 1;
        if (days < 1 || days > MAX_DAYS) throw badRequest("Choose a date range of 1 to 14 days.");
        BigDecimal budget = InputValidation.normalizeCost(plan.budgetPhp());

        Set<String> codes = plan.tagCodes() == null ? Set.of() : plan.tagCodes();
        if (codes.size() > 10 || codes.stream().anyMatch(code -> code == null || code.isBlank() || code.length() > 4)) {
            throw badRequest("Choose up to 10 valid tags.");
        }
        List<Tag> preferences = tags.findAllById(codes);
        if (preferences.size() != codes.size()) throw badRequest("One or more tags could not be found.");
        return new ValidPlan(name, start, end, days, budget, codes, preferences);
    }

    private SavedTrip generateTrip(int userId, ValidPlan plan, Integer preferredId) {
        BigDecimal budget = plan.budget();
        List<Tag> preferences = plan.tags();

        List<Location> places = locations.findTripCandidates();
        List<Trip.Stop> stops = new ArrayList<>();
        BigDecimal total = BigDecimal.ZERO;
        if (preferredId != null) {
            Location preferred = places.stream()
                    .filter(place -> preferredId.equals(place.getLocationID()))
                    .findFirst().orElseThrow(() -> badRequest("Choose an available preferred place in Lipa City."));
            BigDecimal cost = preferred.getEstimatedCostPhp();
            if (budget != null && cost == null) {
                throw badRequest("The preferred place has no estimated cost. Clear the budget or choose a different place.");
            }
            if (budget != null && cost.compareTo(budget) > 0) {
                throw badRequest("The preferred place exceeds your budget. Increase the budget or choose a different place.");
            }
            stops.add(new Trip.Stop(preferredId, preferred.getLocName(), 1, cost));
            if (cost != null) total = cost;
        }

        var candidates = places.stream()
                .filter(location -> !Objects.equals(preferredId, location.getLocationID()))
                .map(location -> new Candidate(location, matchCount(location, preferences)))
                .filter(candidate -> preferences.isEmpty() || candidate.matches() > 0)
                .sorted(Comparator.comparingLong(Candidate::matches).reversed()
                        .thenComparing(candidate -> candidate.location().getEstimatedCostPhp(),
                                Comparator.nullsLast(Comparator.naturalOrder()))
                        .thenComparing(candidate -> candidate.location().getLocName(), String.CASE_INSENSITIVE_ORDER)
                        .thenComparingInt(candidate -> candidate.location().getLocationID()))
                .toList();

        for (Candidate candidate : candidates) {
            if (stops.size() == plan.days() * STOPS_PER_DAY) break;
            Location place = candidate.location();
            BigDecimal cost = place.getEstimatedCostPhp();
            BigDecimal nextTotal = cost == null ? total : total.add(cost);
            if (budget != null && (cost == null || nextTotal.compareTo(budget) > 0)) continue;
            stops.add(new Trip.Stop(place.getLocationID(), place.getLocName(), stops.size() / STOPS_PER_DAY + 1, cost));
            total = nextTotal;
        }
        if (stops.isEmpty()) throw badRequest("No places match. Try different tags or a higher budget.");
        return save(userId, plan, total, stops);
    }

    private SavedTrip save(int userId, ValidPlan plan, BigDecimal total, List<Trip.Stop> stops) {
        return SavedTrip.from(trips.save(new Trip(userId, plan.name(), plan.start(), plan.end(), plan.budget(),
                total, plan.codes(), stops)));
    }

    private static long matchCount(Location place, List<Tag> preferences) {
        if (preferences.isEmpty()) return 0;
        Set<String> attached = place.getTags().stream().map(tag -> tag.getCode().strip()).collect(Collectors.toSet());
        String text = (place.getLocName() + " " + place.getBarangay() + " "
                + (place.getDescription() == null ? "" : place.getDescription())).toLowerCase(Locale.ROOT);
        return preferences.stream()
                .filter(tag -> attached.contains(tag.getCode().strip()) || text.contains(tag.getName().toLowerCase(Locale.ROOT)))
                .count();
    }

    private static ResponseStatusException badRequest(String message) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
    }
}
