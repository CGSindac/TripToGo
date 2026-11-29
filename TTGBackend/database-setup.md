# Database Setup for local development

## Lipa City location data

Run `schemas/init.sql` from the `TTGBackend` directory when setting up or upgrading a database. It adds nullable place and proposal coordinates, a peso cost estimate, and the map category tags. Existing places remain available in Browse and appear on the map after coordinates are added. Spring Boot uses this SQL-managed schema and preserves data across restarts.

```powershell
psql -h localhost -U <database-user> -d <database-name> -f schemas/init.sql
.\mvnw.cmd spring-boot:run
```

Users can submit a map pin in **My Reviews → Review a new location**. A signed-in admin can open **My account → Review place submissions** to inspect the pin and approve the place. TripToGo identifies admins through the existing `admins.user_id` membership. Grant it only to an account designated as an administrator.

The catalog uses `GET /locations`, `GET /locations/{id}`, and the existing review moderation API. `GET /locations?mapped=true` returns places with coordinates. `GET /locations/boundary` serves the city outline. `GET /locations/nearby?latitude=…&longitude=…&radiusKm=…` returns pinned places within a radius of up to 50 km, nearest first.

The Lipa City boundary comes from the 2020 Philippine municipal dataset by NAMRIA, the Philippine Statistics Authority and OCHA Philippines, distributed through [geoBoundaries](https://www.geoboundaries.org/api/current/gbOpen/PHL/ADM3/) under [CC BY 3.0 IGO](https://creativecommons.org/licenses/by/3.0/igo/). TripToGo extracts the Lipa feature and uses it to validate user-selected coordinates.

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

