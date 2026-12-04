package com.TripToGo.TTGBackend.Repositories;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.TripToGo.TTGBackend.Models.Location;

import jakarta.persistence.LockModeType;

public interface LocationRepository extends JpaRepository<Location, Integer> {
    int LOCATION_LOCK_NAMESPACE = "review location".hashCode();

    String DISTANCE_SCORE = "(sin(radians(:latitude)) * sin(radians(l.latitude)) "
            + "+ cos(radians(:latitude)) * cos(radians(l.latitude)) * cos(radians(l.longitude - :longitude)))";
    String NEARBY = " from locations l where l.latitude is not null and l.longitude is not null and "
            + DISTANCE_SCORE + " >= cos(:radiusKm / 6371.0)";
    String TRIP_AREA = "lower(l.city) in ('lipa', 'lipa city', 'city of lipa')"
            + " and lower(l.province) = 'batangas' and lower(l.country) = 'philippines'";

    @Query(value = "select 1 from pg_advisory_xact_lock(:namespace, :keyHash)", nativeQuery = true)
    Integer acquireAdvisoryLock(@Param("namespace") int namespace, @Param("keyHash") int keyHash);

    default void lockLocationIdentity(String key) {
        acquireAdvisoryLock(LOCATION_LOCK_NAMESPACE, key.hashCode());
    }

    Page<Location> findByLocNameContainingIgnoreCase(String name, Pageable page);

    @Query("""
            select distinct l from Location l left join fetch l.tags
            where
            """ + TRIP_AREA)
    List<Location> findTripCandidates();

    @Query("""
            select l from Location l
            where (:mapped = false or (l.latitude is not null and l.longitude is not null))
              and (:tripEligible = false or (""" + TRIP_AREA + """
              ))
              and (:filterTags = false or exists (select t.code from Location tagged join tagged.tags t
                  where tagged = l and t.code in :codes))
              and (replace(lower(concat(l.locName, ' ', coalesce(l.barangay, ''), ' ', coalesce(l.city, ''), ' ',
                  l.province, ' ', l.country)), 'é', 'e') like :pattern escape '!'
                  or exists (select t.code from Location tagged join tagged.tags t
                      where tagged = l and replace(lower(t.name), 'é', 'e') like :pattern escape '!'))
            """)
    Page<Location> searchCatalog(String pattern, boolean mapped, boolean tripEligible, boolean filterTags,
            Collection<String> codes, Pageable page);

    @Query(value = "select l.*" + NEARBY + " order by " + DISTANCE_SCORE + " desc, l.location_id",
            countQuery = "select count(*)" + NEARBY, nativeQuery = true)
    Page<Location> findNearby(double latitude, double longitude, double radiusKm, Pageable page);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select l from Location l where l.locationId = :locationId")
    Optional<Location> findForUpdate(Integer locationId);

    @Query("""
            select l from Location l
            where lower(l.locName) = lower(:name)
                and lower(l.country) = lower(:country)
                and lower(l.province) = lower(:province)
                and lower(l.city) = lower(:city)
                and lower(l.barangay) = lower(:barangay)
            order by l.locationId
            """)
    List<Location> findMatchingLocations(String name, String country, String province, String city, String barangay);
}
