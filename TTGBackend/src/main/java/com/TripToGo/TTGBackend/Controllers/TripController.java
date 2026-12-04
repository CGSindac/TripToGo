package com.TripToGo.TTGBackend.Controllers;

import org.springframework.data.web.PagedModel;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.TripToGo.TTGBackend.Services.AuthService;
import com.TripToGo.TTGBackend.Services.TripService;
import com.TripToGo.TTGBackend.Services.TripService.Approval;
import com.TripToGo.TTGBackend.Services.TripService.Plan;
import com.TripToGo.TTGBackend.Services.TripService.SavedTrip;

@RestController
@RequestMapping("/trips")
public class TripController {
    private final AuthService auth;
    private final TripService trips;

    public TripController(AuthService auth, TripService trips) {
        this.auth = auth;
        this.trips = trips;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public SavedTrip create(@RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @RequestBody Plan plan) {
        return trips.create(auth.requireUser(authorization).getUserId(), plan);
    }

    @PostMapping("/approve")
    @ResponseStatus(HttpStatus.CREATED)
    public SavedTrip approve(@RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @RequestBody Approval approval) {
        return trips.approve(auth.requireUser(authorization).getUserId(), approval);
    }

    @PostMapping("/{tripId}/cancel")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void cancel(@RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @PathVariable int tripId) {
        trips.cancel(auth.requireUser(authorization).getUserId(), tripId);
    }

    @GetMapping("/current")
    public ResponseEntity<SavedTrip> current(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization) {
        return trips.current(auth.requireUser(authorization).getUserId())
                .map(ResponseEntity::ok).orElseGet(() -> ResponseEntity.noContent().build());
    }

    @GetMapping
    public PagedModel<SavedTrip> saved(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @RequestParam(defaultValue = "0") int page) {
        return new PagedModel<>(trips.saved(auth.requireUser(authorization).getUserId(), page));
    }
}
