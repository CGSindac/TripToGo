package com.TripToGo.TTGBackend.Services;

import java.math.BigDecimal;
import java.text.Normalizer;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Pattern;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import com.TripToGo.TTGBackend.DTOs.ReviewDTOs.ReviewRequestDTO;
import com.TripToGo.TTGBackend.DTOs.ReviewDTOs.ReviewResponseDTO;
import com.TripToGo.TTGBackend.DTOs.ReviewDTOs.ReviewOptionsDTO.LocationOption;
import com.TripToGo.TTGBackend.DTOs.ReviewDTOs.ReviewOptionsDTO.TagOption;
import com.TripToGo.TTGBackend.DTOs.ReviewDTOs.ReviewRequestDTO.Address;
import com.TripToGo.TTGBackend.DTOs.ReviewDTOs.ReviewRequestDTO.NewLocation;
import com.TripToGo.TTGBackend.Models.Location;
import com.TripToGo.TTGBackend.Models.Review;
import com.TripToGo.TTGBackend.Models.ReviewLocationProposal;
import com.TripToGo.TTGBackend.Models.ReviewStatus;
import com.TripToGo.TTGBackend.Models.Tag;
import com.TripToGo.TTGBackend.Models.User;
import com.TripToGo.TTGBackend.Models.Admin;
import com.TripToGo.TTGBackend.Repositories.ReviewRepo.ReviewAccountRepository;
import com.TripToGo.TTGBackend.Repositories.ReviewRepo.ReviewLocationRepository;
import com.TripToGo.TTGBackend.Repositories.ReviewRepo.ReviewRepository;
import com.TripToGo.TTGBackend.Repositories.ReviewRepo.ReviewTagRepository;

@Service
@Transactional(readOnly = true)
public class ReviewService {
    private static final int PAGE_SIZE = 20;
    private static final Pattern WHITESPACE = Pattern.compile("\\s+", Pattern.UNICODE_CHARACTER_CLASS);
    private static final Sort RECENT_REVIEWS = Sort.by(Sort.Direction.DESC, "creationDate", "reviewID");

    private final ReviewRepository reviews;
    private final ReviewLocationRepository locations;
    private final ReviewTagRepository tags;
    private final ReviewAccountRepository accounts;
    private final LocationService locationService;

    public ReviewService(ReviewRepository reviews, ReviewLocationRepository locations,
            ReviewTagRepository tags, ReviewAccountRepository accounts, LocationService locationService) {
        this.reviews = reviews;
        this.locations = locations;
        this.tags = tags;
        this.accounts = accounts;
        this.locationService = locationService;
    }

    public Page<LocationOption> locationOptions(String search, int page) {
        String name = normalizeLine(search);
        if (name.length() > 255 || name.codePoints().anyMatch(Character::isISOControl)) {
            throw badRequest("Location search must contain at most 255 valid characters.");
        }
        return locations.findByLocNameContainingIgnoreCase(name,
                pageRequest(page, Sort.by("locName", "locationId")))
                .map(location -> new LocationOption(location.getLocationID(), location.getLocName(),
                        new Address(location.getCountry(), location.getProvince(),
                                location.getCity(), location.getBarangay())));
    }

    public List<TagOption> tagOptions() {
        return tags.findAllByOrderByNameAscCodeAsc().stream()
                .map(tag -> new TagOption(tag.getCode().strip(), tag.getName(), tag.getDescription()))
                .toList();
    }

    public Page<ReviewResponseDTO> publishedForLocation(int locationId, int page) {
        if (!locations.existsById(locationId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Location was not found.");
        }
        return reviews.findByLocation_LocationIdAndStatus(
                locationId, ReviewStatus.VERIFIED, pageRequest(page, RECENT_REVIEWS))
                .map(review -> toResponse(review, false));
    }

    public Page<ReviewResponseDTO> submittedBy(User user, int page) {
        return reviews.findByUser_UserId(user.getUserId(), pageRequest(page, RECENT_REVIEWS))
                .map(review -> toResponse(review, true));
    }

    public ReviewResponseDTO getReview(int reviewId, User viewer) {
        Review review = reviews.findById(reviewId).orElseThrow(ReviewService::reviewNotFound);
        if (review.getStatus() == ReviewStatus.VERIFIED) return toResponse(review, false);
        if (viewer != null) {
            boolean isAuthor = review.getUser() != null && viewer.getUserId().equals(review.getUser().getUserId());
            if (isAuthor || accounts.findAdmin(viewer.getUserId()).isPresent()) return toResponse(review, true);
        }
        throw reviewNotFound();
    }

    public Page<ReviewResponseDTO> pending(User user, int page) {
        requireAdmin(user);
        return reviews.findByStatusIn(List.of(ReviewStatus.PENDING_LOCATION, ReviewStatus.PENDING),
                pageRequest(page, Sort.by("creationDate", "reviewID")))
                .map(review -> toResponse(review, true));
    }

    @Transactional
    public ReviewResponseDTO submit(User user, ReviewRequestDTO request) {
        boolean existingLocation = request.locationId() != null;
        if (existingLocation == (request.newLocation() != null)) {
            throw badRequest("Supply either locationId or newLocation.");
        }
        Integer locationId = existingLocation
                ? requireWholeNumber(request.locationId(), 1, Integer.MAX_VALUE, "locationId")
                : null;
        ReviewLocationProposal proposal = existingLocation ? null : normalizeProposal(request.newLocation());

        Review review = new Review();
        review.setUser(user);
        review.setEnjoymentRating(requireWholeNumber(request.enjoymentRating(), 1, 10, "enjoymentRating"));
        review.setBudgetRating(requireWholeNumber(request.budgetRating(), 1, 10, "budgetRating"));
        review.setWrittenReview(normalizeReviewText(request.writtenReview()));
        Set<Tag> selectedTags = resolveTags(request.tagCodes());
        if (proposal != null && selectedTags.stream().filter(tag -> isPlaceCategory(tag.getCode())).count() != 1) {
            throw badRequest("Select one category for the proposed location.");
        }
        review.addTags(selectedTags);

        if (existingLocation) {
            Location location = lockLocation(locationId);
            review.setLocation(location);
            verify(review, null);
        } else {
            if (matchingLocation(proposal).isPresent()) {
                throw conflict("This location is already listed. Submit using its locationId.");
            }
            review.setProposedLocation(proposal);
            review.setStatus(ReviewStatus.PENDING_LOCATION);
        }
        return toResponse(reviews.save(review), true);
    }

    @Transactional
    public ReviewResponseDTO approveLocation(int reviewId, User user) {
        requireAdmin(user);
        Review review = lockReview(reviewId);
        if (review.getLocation() != null && (review.getStatus() == ReviewStatus.PENDING
                || review.getStatus() == ReviewStatus.VERIFIED) && review.getProposedLocation() != null) {
            return toResponse(review, true);
        }
        if (review.getStatus() != ReviewStatus.PENDING_LOCATION || review.getProposedLocation() == null) {
            throw conflict("This review is not awaiting location approval.");
        }
        ReviewLocationProposal proposal = review.getProposedLocation();

        // A proposal may be pending on several reviews. Serialize location creation by address and name.
        locationService.lockLocationIdentity(proposal.getKey());
        Location location = matchingLocation(proposal)
                .map(match -> lockLocation(match.getLocationID()))
                .orElseGet(() -> createLocation(proposal, review.getTags()));
        review.setLocation(location);
        review.setStatus(ReviewStatus.PENDING);
        return toResponse(review, true);
    }

    @Transactional
    public ReviewResponseDTO approveReview(int reviewId, User user) {
        Admin admin = requireAdmin(user);
        Review review = lockReview(reviewId);
        if (review.getStatus() == ReviewStatus.VERIFIED) {
            return toResponse(review, true);
        }
        if (review.getStatus() != ReviewStatus.PENDING || review.getLocation() == null) {
            throw conflict("The location must be approved before the review can be verified.");
        }
        review.setLocation(lockLocation(review.getLocation().getLocationID()));
        verify(review, admin);
        return toResponse(review, true);
    }

    @Transactional
    public ReviewResponseDTO rejectReview(int reviewId, User user) {
        Admin admin = requireAdmin(user);
        Review review = lockReview(reviewId);
        if (review.getStatus() == ReviewStatus.VERIFIED) {
            throw conflict("This review has already been verified.");
        }
        if (review.getStatus() != ReviewStatus.REJECTED) {
            review.setVerifiedBy(admin);
            review.setStatus(ReviewStatus.REJECTED);
        }
        return toResponse(review, true);
    }

    private Review lockReview(int reviewId) {
        return reviews.findForUpdate(reviewId).orElseThrow(ReviewService::reviewNotFound);
    }

    private Location lockLocation(int locationId) {
        return locations.findForUpdate(locationId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Location was not found."));
    }

    private Admin requireAdmin(User user) {
        return accounts.findAdmin(user.getUserId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.FORBIDDEN, "Admin access is required."));
    }

    private Optional<Location> matchingLocation(ReviewLocationProposal proposal) {
        return locations.findMatchingLocations(proposal.getName(), proposal.getCountry(), proposal.getProvince(),
                proposal.getCity(), proposal.getBarangay()).stream().findFirst();
    }

    private Location createLocation(ReviewLocationProposal proposal, Set<Tag> submittedTags) {
        Location location = new Location();
        location.setName(proposal.getName());
        location.setCountry(proposal.getCountry());
        location.setProvince(proposal.getProvince());
        location.setCity(proposal.getCity());
        location.setBarangay(proposal.getBarangay());
        location.setCoordinates(proposal.getLatitude(), proposal.getLongitude());
        location.setDescription(proposal.getDescription());
        location.setEstimatedCostPhp(proposal.getEstimatedCostPhp());
        location.getTags().addAll(submittedTags);
        return locations.save(location);
    }

    private static void verify(Review review, Admin admin) {
        review.getTags().stream().filter(tag -> !isPlaceCategory(tag.getCode()))
                .forEach(review.getLocation().getTags()::add);
        review.setVerifiedBy(admin);
        review.setStatus(ReviewStatus.VERIFIED);
    }

    private static boolean isPlaceCategory(String code) {
        return switch (code.strip()) {
            case "ATRC", "REST", "CAFE", "SHOP", "LOCL" -> true;
            default -> false;
        };
    }

    private Set<Tag> resolveTags(List<String> codes) {
        if (codes == null || codes.isEmpty()) {
            return Set.of();
        }
        Set<String> normalizedCodes = new HashSet<>();
        for (String code : codes) {
            normalizedCodes.add(requireLine(code, "tagCode", 4));
        }
        List<Tag> selected = tags.findAllById(normalizedCodes);
        if (selected.size() != normalizedCodes.size()) {
            throw badRequest("One or more tag codes are unknown.");
        }
        return new HashSet<>(selected);
    }

    private ReviewLocationProposal normalizeProposal(NewLocation newLocation) {
        Address address = newLocation.address();
        if (address == null) {
            throw badRequest("A proposed location requires an address.");
        }
        if (newLocation.latitude() == null && newLocation.longitude() == null) {
            throw badRequest("Select a map pin for the proposed location.");
        }
        String country = requireLine(address.country(), "country", 25);
        String province = requireLine(address.province(), "province", 255);
        String city = requireLine(address.city(), "city", 255);
        locationService.validatePin(newLocation.latitude(), newLocation.longitude(), country, province, city);
        return new ReviewLocationProposal(
                requireLine(newLocation.name(), "location name", 255),
                country, province, city, requireLine(address.barangay(), "barangay", 255),
                newLocation.latitude(), newLocation.longitude(), LocationService.normalizeDescription(newLocation.description()),
                LocationService.normalizeCost(newLocation.estimatedCostPhp()));
    }

    private static int requireWholeNumber(BigDecimal value, int minimum, int maximum, String field) {
        if (value != null && value.compareTo(BigDecimal.valueOf(minimum)) >= 0
                && value.compareTo(BigDecimal.valueOf(maximum)) <= 0 && value.stripTrailingZeros().scale() <= 0) {
            return value.intValueExact();
        }
        throw badRequest(field + " must be a whole number from " + minimum + " to " + maximum + ".");
    }

    private static String normalizeLine(String value) {
        if (value == null) {
            return "";
        }
        return WHITESPACE.matcher(Normalizer.normalize(value, Normalizer.Form.NFKC))
                .replaceAll(" ").strip();
    }

    private static String requireLine(String value, String field, int maxLength) {
        String normalized = normalizeLine(value);
        if (normalized.isEmpty() || normalized.length() > maxLength
                || normalized.codePoints().anyMatch(Character::isISOControl)) {
            throw badRequest(field + " must contain 1 to " + maxLength + " valid characters.");
        }
        return normalized;
    }

    private static String normalizeReviewText(String value) {
        String text = value == null ? "" : Normalizer.normalize(value, Normalizer.Form.NFKC).strip();
        if (text.isEmpty() || text.length() > 2_000 || text.indexOf(0) >= 0) {
            throw badRequest("Write a comment between 1 and 2000 characters.");
        }
        return text;
    }

    private static PageRequest pageRequest(int page, Sort sort) {
        if (page < 0 || page > Integer.MAX_VALUE / PAGE_SIZE) {
            throw badRequest("Invalid page number.");
        }
        return PageRequest.of(page, PAGE_SIZE, sort);
    }

    private static ReviewResponseDTO toResponse(Review review, boolean includeProposal) {
        Location location = review.getLocation();
        ReviewLocationProposal proposal = review.getProposedLocation();
        NewLocation details = null;
        if (includeProposal && proposal != null) {
            details = new NewLocation(proposal.getName(),
                    new Address(proposal.getCountry(), proposal.getProvince(), proposal.getCity(), proposal.getBarangay()),
                    proposal.getLatitude(), proposal.getLongitude(), proposal.getDescription(), proposal.getEstimatedCostPhp());
        }
        String locationName = location != null ? location.getLocName() : details == null ? null : details.name();
        Address locationAddress = location == null ? null
                : new Address(location.getCountry(), location.getProvince(), location.getCity(), location.getBarangay());
        User author = review.getUser();
        List<Tag> reviewTags = review.getTags().stream().sorted(Comparator.comparing(Tag::getCode)).toList();
        return new ReviewResponseDTO(review.getReviewID(),
                author == null ? null : author.getUserId(),
                location == null ? null : location.getLocationID(),
                locationName, locationAddress, details, author == null ? null : author.getUsername(),
                reviewTags.stream().map(tag -> tag.getCode().strip()).toList(),
                reviewTags.stream().map(Tag::getName).toList(),
                review.getEnjoymentRating(), review.getBudgetRating(), review.getWrittenReview(),
                review.getStatus(), review.getCreationDate());
    }

    private static ResponseStatusException reviewNotFound() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "Review was not found.");
    }

    private static ResponseStatusException badRequest(String message) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
    }

    private static ResponseStatusException conflict(String message) {
        return new ResponseStatusException(HttpStatus.CONFLICT, message);
    }
}
