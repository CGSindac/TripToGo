package com.TripToGo.TTGBackend.Components;

import java.math.BigDecimal;
import java.text.Normalizer;
import java.util.regex.Pattern;

import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

/**
 * Shared input normalization and validation helpers used across services.
 */
public final class InputValidation {
    private static final Pattern WHITESPACE = Pattern.compile("\\s+", Pattern.UNICODE_CHARACTER_CLASS);

    private InputValidation() {}

    public static String normalizeLine(String value) {
        if (value == null) {
            return "";
        }
        return WHITESPACE.matcher(Normalizer.normalize(value, Normalizer.Form.NFKC))
                .replaceAll(" ").strip();
    }

    public static String cleanLine(String value, String field, int maxLength, boolean required) {
        String cleaned = normalizeLine(value);
        if ((required && cleaned.isEmpty()) || cleaned.length() > maxLength
                || cleaned.codePoints().anyMatch(Character::isISOControl)) {
            throw badRequest(field + " must contain " + (required ? "1 to " : "at most ")
                    + maxLength + " valid characters.");
        }
        return cleaned;
    }

    public static String normalizeDescription(String value) {
        String description = value == null ? "" : value.strip();
        if (description.length() > 2000 || description.indexOf(0) >= 0) {
            throw badRequest("Description must contain at most 2000 valid characters.");
        }
        return description.isEmpty() ? null : description;
    }

    public static BigDecimal normalizeCost(BigDecimal cost) {
        if (cost != null && (cost.signum() < 0 || cost.compareTo(new BigDecimal("99999999.99")) > 0
                || cost.stripTrailingZeros().scale() > 2)) {
            throw badRequest("Enter a nonnegative estimated cost in pesos with up to two decimal places.");
        }
        return cost;
    }

    public static ResponseStatusException badRequest(String message) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
    }
}
