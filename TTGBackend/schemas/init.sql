CREATE TABLE IF NOT EXISTS tags(
	tag_code CHAR(4) NOT NULL,
	tag_name VARCHAR(25) NOT NULL,
	tag_description TEXT,

	PRIMARY KEY(tag_code)
);

CREATE TABLE IF NOT EXISTS locations(
	location_id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
	location_name TEXT NOT NULL,
	country VARCHAR(25) NOT NULL,
	province TEXT NOT NULL,
	city TEXT NOT NULL,
	barangay TEXT NOT NULL,
	location_description TEXT,
	enjoyment_rating DECIMAL(3, 1) NOT NULL DEFAULT 0,
	budget_rating DECIMAL(3, 1) NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS location_tags(
	location_id INTEGER NOT NULL,
	tag_code CHAR(4) NOT NULL,

	CONSTRAINT fk_location_id
		FOREIGN KEY(location_id) REFERENCES locations(location_id),

	CONSTRAINT fk_tag_code
		FOREIGN KEY(tag_code) REFERENCES tags(tag_code)
);

ALTER TABLE locations ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION;
ALTER TABLE locations ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION;
ALTER TABLE locations ADD COLUMN IF NOT EXISTS estimated_cost_php NUMERIC(10, 2);

CREATE TABLE IF NOT EXISTS users(
	user_id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
	username VARCHAR (50) UNIQUE NOT NULL,
	password_hash VARCHAR(255) NOT NULL,
	email VARCHAR(100) UNIQUE NOT NULL,
	role_category VARCHAR(20) NOT NULL DEFAULT 'USER',
	active BOOLEAN NOT NULL DEFAULT TRUE,
	created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS active BOOLEAN NOT NULL DEFAULT TRUE;
UPDATE users SET active = TRUE WHERE active IS NULL;
ALTER TABLE users ALTER COLUMN active SET DEFAULT TRUE;
ALTER TABLE users ALTER COLUMN active SET NOT NULL;

CREATE TABLE IF NOT EXISTS admins(
	admin_id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
	user_id INT UNIQUE REFERENCES users(user_id)
);

CREATE TABLE IF NOT EXISTS reviews(
	review_id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
	user_id INT,
	location_id INT,
	enjoyment_rating INT NOT NULL,
	budget_rating INT NOT NULL,
	written_review TEXT,
	stat VARCHAR(20) DEFAULT 'PENDING',
	verified_by_admin_id INT REFERENCES admins(admin_id),
	proposed_location_name VARCHAR(255),
	proposed_country VARCHAR(25),
	proposed_province VARCHAR(255),
	proposed_city VARCHAR(255),
	proposed_barangay VARCHAR(255),
	proposed_location_key TEXT,
	created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

	CONSTRAINT fk_user_id
		FOREIGN KEY(user_id) REFERENCES users(user_id),

	CONSTRAINT fk_location_id
		FOREIGN KEY(location_id) REFERENCES locations(location_id)
);

CREATE TABLE IF NOT EXISTS review_tags(
	review_id INT NOT NULL REFERENCES reviews(review_id),
	tag_code CHAR(4) NOT NULL REFERENCES tags(tag_code),
	PRIMARY KEY(review_id, tag_code)
);

ALTER TABLE reviews ADD COLUMN IF NOT EXISTS proposed_latitude DOUBLE PRECISION;
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS proposed_longitude DOUBLE PRECISION;
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS proposed_description TEXT;
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS proposed_estimated_cost_php NUMERIC(10, 2);

INSERT INTO tags (tag_code, tag_name) VALUES
    ('ATRC', 'Attractions'), ('REST', 'Restaurants'), ('CAFE', 'Cafés'),
    ('SHOP', 'Shops'), ('LOCL', 'Local spots')
ON CONFLICT (tag_code) DO NOTHING;

CREATE UNIQUE INDEX IF NOT EXISTS tags_unique_name ON tags (lower(tag_name));
CREATE SEQUENCE IF NOT EXISTS custom_tag_codes MAXVALUE 9999;

CREATE TABLE IF NOT EXISTS trips (
    trip_id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id INT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    name VARCHAR(80) NOT NULL,
    start_date DATE,
    end_date DATE,
    budget_php NUMERIC(10, 2),
    estimated_cost_php NUMERIC(12, 2) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS trips_user_latest ON trips (user_id, trip_id DESC);
ALTER TABLE trips ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS trip_tags (
    trip_id INT NOT NULL REFERENCES trips(trip_id) ON DELETE CASCADE,
    tag_code CHAR(4) NOT NULL REFERENCES tags(tag_code),
    PRIMARY KEY (trip_id, tag_code)
);

CREATE TABLE IF NOT EXISTS trip_stops (
    trip_id INT NOT NULL REFERENCES trips(trip_id) ON DELETE CASCADE,
    stop_index INT NOT NULL,
    location_id INT NOT NULL,
    name TEXT NOT NULL,
    visit_day INT NOT NULL,
    estimated_cost_php NUMERIC(10, 2),
    PRIMARY KEY (trip_id, stop_index)
);
