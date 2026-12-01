package com.TripToGo.TTGBackend.Controllers;

import org.springframework.http.HttpHeaders;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;

import com.TripToGo.TTGBackend.DTOs.ReviewDTOs.ReviewOptionsDTO.TagOption;
import com.TripToGo.TTGBackend.Services.AuthService;
import com.TripToGo.TTGBackend.Services.TagService;

@RestController
public class TagController {
    public record NewTag(String name) {}

    private final TagService tags;
    private final AuthService auth;

    public TagController(TagService tags, AuthService auth) {
        this.tags = tags;
        this.auth = auth;
    }

    @PostMapping("/tags")
    public TagOption create(@RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @RequestBody NewTag request) {
        auth.requireUser(authorization);
        return tags.create(request == null ? null : request.name());
    }
}
