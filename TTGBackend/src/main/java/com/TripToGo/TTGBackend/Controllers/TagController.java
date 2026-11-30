package com.TripToGo.TTGBackend.Controllers;

import java.util.Optional;

import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import com.TripToGo.TTGBackend.DTOs.ReviewDTOs.ReviewOptionsDTO.TagOption;
import com.TripToGo.TTGBackend.Services.AuthService;

@RestController
@CrossOrigin
public class TagController {
    public record NewTag(String name) {}

    private final JdbcClient jdbc;
    private final AuthService auth;

    public TagController(JdbcClient jdbc, AuthService auth) {
        this.jdbc = jdbc;
        this.auth = auth;
    }

    @PostMapping("/tags")
    public TagOption create(@RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @RequestBody NewTag request) {
        auth.requireUser(authorization);
        String name = request.name() == null ? "" : request.name().strip().replaceAll("\\s+", " ");
        if (name.isEmpty() || name.length() > 25 || name.chars().noneMatch(Character::isLetterOrDigit)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Enter a tag name with 1 to 25 characters.");
        }

        while (true) {
            Optional<TagOption> existing = jdbc.sql("""
                    select tag_code, tag_name, tag_description from tags where lower(tag_name) = lower(:name)
                    """).param("name", name)
                    .query((row, i) -> new TagOption(row.getString(1).strip(), row.getString(2), row.getString(3)))
                    .optional();
            if (existing.isPresent()) return existing.get();

            Optional<TagOption> added = jdbc.sql("""
                    insert into tags (tag_code, tag_name)
                    values (lpad(nextval('custom_tag_codes')::text, 4, '0'), :name)
                    on conflict do nothing returning tag_code
                    """).param("name", name)
                    .query((row, i) -> new TagOption(row.getString(1).strip(), name, null)).optional();
            if (added.isPresent()) return added.get();
        }
    }

    @ExceptionHandler(ResponseStatusException.class)
    public ProblemDetail handleTagError(ResponseStatusException exception) {
        return exception.getBody();
    }
}
