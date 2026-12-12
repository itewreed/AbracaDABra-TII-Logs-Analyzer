// SQLite schema for stored TII logs. Bump SCHEMA_VERSION and add a migration when changing it.
export const SCHEMA_VERSION = 1;

export const SCHEMA_SQL = `
-- Reference data: AbracaDABra's dab-tx-list.csv (FMLIST), plus transmitters only known from logs
CREATE TABLE IF NOT EXISTS tx_list_import (
  id            INTEGER PRIMARY KEY,
  file_mtime    TEXT,
  imported_at   TEXT NOT NULL,
  sha256        TEXT NOT NULL UNIQUE,
  row_count     INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS site (
  id            INTEGER PRIMARY KEY,
  country       TEXT NOT NULL DEFAULT '',   -- ISO code; '' when only known from a log
  name          TEXT NOT NULL,
  lat           REAL NOT NULL,
  lon           REAL NOT NULL,
  altitude_m    REAL,                       -- terrain above sea level
  region        TEXT,                       -- optional, e.g. county; not filled yet
  UNIQUE (country, name, lat, lon)
);

CREATE TABLE IF NOT EXISTS ensemble (
  id            INTEGER PRIMARY KEY,
  ueid          TEXT NOT NULL,              -- ECC + EId, e.g. E010BC
  channel       TEXT NOT NULL,
  freq_khz      INTEGER,
  label         TEXT,
  country       TEXT,
  UNIQUE (ueid, channel)
);

CREATE TABLE IF NOT EXISTS transmitter (   -- one ensemble radiated from one site
  id            INTEGER PRIMARY KEY,
  source        TEXT NOT NULL CHECK (source IN ('fmlist', 'log')),
  fmlist_id     INTEGER UNIQUE,
  site_id       INTEGER NOT NULL REFERENCES site(id),
  ensemble_id   INTEGER NOT NULL REFERENCES ensemble(id),
  tii_main      INTEGER NOT NULL,
  tii_sub       INTEGER NOT NULL,
  ant_height_m  REAL,
  polarization  TEXT,
  erp_kw        REAL,
  directivity   TEXT,
  first_seen_import INTEGER REFERENCES tx_list_import(id),
  last_seen_import  INTEGER REFERENCES tx_list_import(id)
);
CREATE INDEX IF NOT EXISTS transmitter_lookup ON transmitter(ensemble_id, tii_main, tii_sub);
CREATE UNIQUE INDEX IF NOT EXISTS transmitter_log_unique
  ON transmitter(ensemble_id, tii_main, tii_sub, site_id) WHERE source = 'log';

-- Reception data: TII log CSVs
CREATE TABLE IF NOT EXISTS log_file (
  id            INTEGER PRIMARY KEY,
  filename      TEXT NOT NULL,
  sha256        TEXT NOT NULL UNIQUE,
  imported_at   TEXT NOT NULL,
  time_zone     TEXT NOT NULL DEFAULT 'UTC', -- from the header, e.g. "Zeit (UTC)"
  has_coords    INTEGER NOT NULL,
  row_count     INTEGER NOT NULL,
  first_time    TEXT,
  last_time     TEXT
);

CREATE TABLE IF NOT EXISTS measurement (   -- one ensemble at one moment; SNR etc. are per ensemble
  id            INTEGER PRIMARY KEY,
  log_file_id   INTEGER NOT NULL REFERENCES log_file(id) ON DELETE CASCADE,
  time          TEXT NOT NULL,              -- as logged, "YYYY-MM-DD HH:MM:SS" in log_file.time_zone
  ensemble_id   INTEGER NOT NULL REFERENCES ensemble(id),
  label         TEXT,                       -- label as received
  num_services  INTEGER,
  snr_db        REAL,
  rf_level_dbm  REAL,
  rx_lat        REAL,
  rx_lon        REAL,
  rx_alt_m      REAL,
  UNIQUE (log_file_id, time, ensemble_id)
);
CREATE INDEX IF NOT EXISTS measurement_time ON measurement(time);
CREATE INDEX IF NOT EXISTS measurement_ens_time ON measurement(ensemble_id, time);

CREATE TABLE IF NOT EXISTS tii_detection (
  id             INTEGER PRIMARY KEY,
  measurement_id INTEGER NOT NULL REFERENCES measurement(id) ON DELETE CASCADE,
  tii_main       INTEGER NOT NULL,
  tii_sub        INTEGER NOT NULL,
  level_db       REAL,
  transmitter_id INTEGER REFERENCES transmitter(id),   -- NULL = TII not in any transmitter list
  distance_km    REAL,
  azimuth_deg    REAL,
  logged_location TEXT,
  logged_power_kw REAL,
  UNIQUE (measurement_id, tii_main, tii_sub)
);
CREATE INDEX IF NOT EXISTS tii_detection_tx ON tii_detection(transmitter_id);

-- The stored logs in the shape of the original CSV (canonical English column names)
CREATE VIEW IF NOT EXISTS reception_flat AS
SELECT m.log_file_id, f.time_zone, m.time, e.channel, e.freq_khz, e.ueid, m.label, m.num_services,
       m.snr_db, m.rf_level_dbm, d.tii_main, d.tii_sub, d.level_db,
       coalesce(s.name, d.logged_location) AS location, coalesce(t.erp_kw, d.logged_power_kw) AS erp_kw,
       d.distance_km, d.azimuth_deg, s.lat AS tx_lat, s.lon AS tx_lon, s.altitude_m AS tx_alt_m,
       t.ant_height_m, m.rx_lat, m.rx_lon, m.rx_alt_m, s.country
FROM measurement m
JOIN log_file f ON f.id = m.log_file_id
JOIN ensemble e ON e.id = m.ensemble_id
LEFT JOIN tii_detection d ON d.measurement_id = m.id
LEFT JOIN transmitter t ON t.id = d.transmitter_id
LEFT JOIN site s ON s.id = t.site_id;
`;
