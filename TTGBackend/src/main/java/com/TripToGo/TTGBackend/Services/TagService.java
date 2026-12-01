package com.TripToGo.TTGBackend.Services;

import java.util.Optional;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import com.TripToGo.TTGBackend.Components.InputValidation;
import com.TripToGo.TTGBackend.DTOs.ReviewDTOs.ReviewOptionsDTO.TagOption;

/**
 * Handles creation and lookup of shared location/review tags.
 */
@Service
public class TagService {
    private final JdbcClient jdbc;

    public TagService(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Transactional
    public TagOption create(String rawName) {
        String name = InputValidation.normalizeLine(rawName);
        if (name.isEmpty() || name.length() > 25 || name.chars().noneMatch(Character::isLetterOrDigit)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Enter a tag name with 1 to 25 characters.");
        }

        while (true) {
            Optional<TagOption> existing = jdbc.sql("""
                    select tag_code, tag_name, tag_description from tags where lower(tag_name) = lower(:name)
                    """).param("name", name)
                    .query((row, i) -> new TagOption(row.getString(1).strip(), row.getString(2), row.getString(3)))
                    .optional();
            if (existing.isPresent()) {
                return existing.get();
            }

            Optional<TagOption> added = jdbc.sql("""
                    insert into tags (tag_code, tag_name)
                    values (lpad(nextval('custom_tag_codes')::text, 4, '0'), :name)
                    on conflict do nothing returning tag_code
                    """).param("name", name)
                    .query((row, i) -> new TagOption(row.getString(1).strip(), name, null)).optional();
            if (added.isPresent()) {
                return added.get();
            }
        }
    }
}
