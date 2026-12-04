# Database Setup for local development

## Lipa City location data

Run `schemas/init.sql` from the `TTGBackend` directory when setting up or upgrading a database. It adds nullable place and proposal coordinates, a peso cost estimate, and the map category tags. Existing places remain available in Browse and appear on the map after coordinates are added. Spring Boot uses this SQL-managed schema and preserves data across restarts.

```powershell
psql -h localhost -U <database-user> -d <database-name> -f schemas/init.sql
.\mvnw.cmd spring-boot:run
```

Users can submit a map pin in **My Reviews → Review a new location**. Admins can inspect the pin and approve the place from **Admin workspace → Open moderation queue**.

The catalog uses `GET /locations`, `GET /locations/{id}`, and the existing review moderation API. `GET /locations?mapped=true` returns places with coordinates. `GET /locations/boundary` serves the city outline. `GET /locations/nearby?latitude=…&longitude=…&radiusKm=…` returns pinned places within a radius of up to 50 km, nearest first.

The Lipa City boundary comes from the 2020 Philippine municipal dataset by NAMRIA, the Philippine Statistics Authority and OCHA Philippines, distributed through [geoBoundaries](https://www.geoboundaries.org/api/current/gbOpen/PHL/ADM3/) under [CC BY 3.0 IGO](https://creativecommons.org/licenses/by/3.0/igo/). TripToGo extracts the Lipa feature and uses it to validate user-selected coordinates.

## Admin sign-in on Railway

1. Point the Expo app at the public HTTPS URL of the Railway backend with `EXPO_PUBLIC_API_URL`. Restart Expo for development or rebuild the deployed frontend with that variable.
2. Create the designated administrator's account through the TripToGo app connected to Railway.
3. In the PostgreSQL database used by the Railway backend, run the SQL below with that account's email.
4. Sign out and back in. The backend sends the account's admin status at sign-in, and the updated app opens **Admin workspace** automatically.

```sql
INSERT INTO admins (user_id)
SELECT user_id
FROM users
WHERE email = 'admin@example.com' AND active = true
ON CONFLICT (user_id) DO NOTHING;
```

Use `SPRING_JPA_HIBERNATE_DDL_AUTO=none` on the Railway backend after applying `schemas/init.sql` so database records, including admin grants, survive redeploys.

## Trips and tags

Run `schemas/init.sql` again on an existing database to add trip and tag support, including the `trips.cancelled_at` column. The schema preserves existing accounts, places, and trips. Restart Spring Boot after updating the backend.

| Method and path | Behavior |
| --- | --- |
| `GET /locations/tags` | Lists the shared tags available in Explore. |
| `POST /tags` | Takes `{"name":"Heritage"}` and returns its tag code. Names are case-insensitive when checking for duplicates. |
| `POST /trips` | Plans and saves a trip for the signed-in user. Returns the saved trip with HTTP 201. |
| `POST /trips/approve` | Accepts `{ "plan": { ... }, "stops": [ ... ] }` and saves the stops shown in Explore in the supplied order. Returns HTTP 201, or HTTP 409 if a stop's name, cost, or availability changed after the preview. |
| `GET /trips/current` | Returns the user's newest uncancelled trip, or HTTP 204 if they have none. |
| `GET /trips?page=0` | Lists the user's uncancelled trips, newest first, with 20 trips per page. |
| `POST /trips/{tripId}/cancel` | Records the cancellation for a trip owned by the signed-in user and returns HTTP 204. A repeated request returns HTTP 204 and preserves the original cancellation time. The trip, tags, and stops remain in the database. |

Send the existing bearer token for `POST /tags` and all trip endpoints. The backend takes the trip owner from that token.

```json
{
  "name": "Lipa weekend",
  "startDate": "2027-01-09",
  "endDate": "2027-01-10",
  "budgetPhp": 500,
  "tagCodes": ["ATRC", "CAFE"]
}
```

A trip uses places in the Lipa catalog that match at least one selected tag. A match can come from a place's assigned tags or its name, barangay, or description. The planner favors places matching more tags and uses cheaper stops first among those with the same number of matches. A budget caps the sum of known per-person stop costs in pesos and excludes stops with unknown costs. Dates allow up to three stops per day for up to 14 days. With no dates, the planner makes a flexible one-day plan. Scheduling groups stops by day using the selected date range. It uses estimated venue costs and excludes transportation and opening-hour checks. Newly created tags are shared. Creating a tag leaves place assignment to the existing admin catalog endpoints.

**Foreword**

When reading this, the developer is assume to have a Java JDK and SDK per project specifications. This sections only aims to assist developers in integrating the database in their local environemnts.

**NOTICE**

Initializing the database is integral when you are aiming to use the TTG backend locally for development purposes.

**Prerequisites**

1. Install postgresql (v18.6)
2. User account in postgresql.

**Database Setup**

<u>Windows</u>

1. Open :  ```SQL Shell (psql)```.
2. Create an accoung with username ```ttgdev``` with a secure password with SUPERUSER privilage.
3. Create new database named ```main_db```.
4. configure ```application.properties``` as follows.

```properties
spring.application.name=TTGBackend

spring.datasource.url=jdbc:postgresql://localhost:5432/main_db
spring.datasource.username=ttgdev
spring.datasource.password=<YOUR_SECURE_PASSWORD>

spring.jpa.hibernate.ddl-auto=none
spring.jpa.show-sql=true    
spring.jpa.properties.hibernate.format_sql=true
spring.jpa.database=postgresql
spring.jpa.database-platform=org.hibernate.dialect.PostgreSQLDialect
```

5. Initialize Database using ```init.sql``` found in ```TTGBackend/schemas/```.
```psql
\i '<path-to-init.sql>
```

