package com.TripToGo.TTGBackend.Components;

import java.io.IOException;
import java.util.stream.StreamSupport;

import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.GeometryFactory;
import org.locationtech.jts.geom.LinearRing;
import org.locationtech.jts.geom.Polygon;
import org.locationtech.jts.geom.prep.PreparedGeometry;
import org.locationtech.jts.geom.prep.PreparedGeometryFactory;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@Component
public class LipaBoundary {
    private final GeometryFactory geometryFactory = new GeometryFactory();
    private final JsonNode feature;
    private final PreparedGeometry boundary;

    public LipaBoundary(ObjectMapper mapper) throws IOException {
        try (var input = new ClassPathResource("boundaries/lipa-city.geojson").getInputStream()) {
            feature = mapper.readTree(input);
        }
        JsonNode geometry = feature.required("geometry");
        JsonNode coordinates = geometry.required("coordinates");
        var shape = switch (geometry.required("type").asString()) {
            case "Polygon" -> polygon(coordinates);
            case "MultiPolygon" -> geometryFactory.createMultiPolygon(
                    StreamSupport.stream(coordinates.spliterator(), false).map(this::polygon).toArray(Polygon[]::new));
            default -> throw new IllegalStateException("Lipa's boundary must be a polygon or multipolygon.");
        };
        if (shape.isEmpty() || !shape.isValid()) throw new IllegalStateException("Invalid Lipa boundary geometry.");
        boundary = PreparedGeometryFactory.prepare(shape);
    }

    public JsonNode feature() { return feature; }

    public boolean covers(double latitude, double longitude) {
        return boundary.covers(geometryFactory.createPoint(new Coordinate(longitude, latitude)));
    }

    private Polygon polygon(JsonNode rings) {
        var shell = ring(rings.required(0));
        var holes = new LinearRing[rings.size() - 1];
        for (int index = 0; index < holes.length; index++) holes[index] = ring(rings.required(index + 1));
        return geometryFactory.createPolygon(shell, holes);
    }

    private LinearRing ring(JsonNode positions) {
        var coordinates = StreamSupport.stream(positions.spliterator(), false)
                .map(position -> new Coordinate(position.required(0).doubleValue(), position.required(1).doubleValue()))
                .toArray(Coordinate[]::new);
        return geometryFactory.createLinearRing(coordinates);
    }
}
