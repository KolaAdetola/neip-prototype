-- NEIP prototype schema. Requires PostgreSQL with the PostGIS extension.

CREATE EXTENSION IF NOT EXISTS postgis;

-- Catalogue of measurable indicators. Seeded from src/lib/indicators.ts.
CREATE TABLE IF NOT EXISTS indicators (
  code        text PRIMARY KEY,
  label       text NOT NULL,
  short_label text NOT NULL,
  unit        text NOT NULL,
  kind        text NOT NULL CHECK (kind IN ('percent', 'count', 'number', 'currency')),
  description text NOT NULL DEFAULT '',
  decimals    smallint NOT NULL DEFAULT 0,
  sort_order  smallint NOT NULL DEFAULT 0
);

-- Reference geography: one point per state (36 states + FCT).
-- The sponsor dataset provides reference points, not boundary polygons.
CREATE TABLE IF NOT EXISTS states (
  id         serial PRIMARY KEY,
  code       text NOT NULL UNIQUE,
  name       text NOT NULL UNIQUE,
  geom       geometry(Point, 4326) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS states_geom_gix ON states USING gist (geom);

-- One row per accepted upload. Carries provenance metadata.
CREATE TABLE IF NOT EXISTS datasets (
  id                serial PRIMARY KEY,
  name              text NOT NULL,
  source            text NOT NULL,
  methodology       text NOT NULL DEFAULT '',
  geographic_level  text NOT NULL DEFAULT 'State (reference point)',
  confidence        text NOT NULL DEFAULT 'synthetic'
                    CHECK (confidence IN ('synthetic', 'low', 'medium', 'high')),
  collected_on      date,
  file_name         text NOT NULL,
  file_sha256       text NOT NULL,
  state_rows        integer NOT NULL DEFAULT 0,
  project_rows      integer NOT NULL DEFAULT 0,
  observation_count integer NOT NULL DEFAULT 0,
  status            text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
  uploaded_by       text NOT NULL DEFAULT 'admin',
  uploaded_at       timestamptz NOT NULL DEFAULT now(),
  revoked_at        timestamptz,
  revoked_by        text
);

-- Long format: one value per state, indicator and year, tied to its dataset.
CREATE TABLE IF NOT EXISTS observations (
  id             bigserial PRIMARY KEY,
  dataset_id     integer NOT NULL REFERENCES datasets(id) ON DELETE CASCADE,
  state_id       integer NOT NULL REFERENCES states(id),
  indicator_code text NOT NULL REFERENCES indicators(code),
  year           integer NOT NULL CHECK (year BETWEEN 1990 AND 2100),
  value          double precision NOT NULL,
  data_status    text NOT NULL,
  UNIQUE (dataset_id, state_id, indicator_code, year)
);
CREATE INDEX IF NOT EXISTS observations_lookup_ix ON observations (indicator_code, year);
CREATE INDEX IF NOT EXISTS observations_state_ix ON observations (state_id);

CREATE TABLE IF NOT EXISTS projects (
  id                     bigserial PRIMARY KEY,
  dataset_id             integer NOT NULL REFERENCES datasets(id) ON DELETE CASCADE,
  project_id             text NOT NULL,
  name                   text NOT NULL,
  state_id               integer NOT NULL REFERENCES states(id),
  project_type           text NOT NULL,
  status                 text NOT NULL,
  capacity_kw            double precision NOT NULL CHECK (capacity_kw >= 0),
  beneficiaries_estimate integer NOT NULL CHECK (beneficiaries_estimate >= 0),
  commissioning_year     integer,
  geom                   geometry(Point, 4326) NOT NULL,
  data_status            text NOT NULL,
  UNIQUE (dataset_id, project_id)
);
CREATE INDEX IF NOT EXISTS projects_geom_gix ON projects USING gist (geom);
CREATE INDEX IF NOT EXISTS projects_state_ix ON projects (state_id);

-- Validated uploads waiting for the admin to confirm (expires automatically).
CREATE TABLE IF NOT EXISTS upload_staging (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at  timestamptz NOT NULL DEFAULT now(),
  expires_at  timestamptz NOT NULL DEFAULT (now() + interval '1 hour'),
  file_name   text NOT NULL,
  file_sha256 text NOT NULL,
  payload     jsonb NOT NULL,
  report      jsonb NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_log (
  id     bigserial PRIMARY KEY,
  at     timestamptz NOT NULL DEFAULT now(),
  actor  text NOT NULL,
  action text NOT NULL,
  detail jsonb NOT NULL DEFAULT '{}'::jsonb
);

-- "Current" values: the newest active dataset wins for each state/indicator/year.
-- Revoking a dataset makes the previous values visible again.
CREATE OR REPLACE VIEW current_observations AS
SELECT DISTINCT ON (o.state_id, o.indicator_code, o.year)
       o.state_id, o.indicator_code, o.year, o.value, o.data_status, o.dataset_id
FROM observations o
JOIN datasets d ON d.id = o.dataset_id AND d.status = 'active'
ORDER BY o.state_id, o.indicator_code, o.year, d.uploaded_at DESC, d.id DESC;

CREATE OR REPLACE VIEW current_projects AS
SELECT DISTINCT ON (p.project_id)
       p.id, p.project_id, p.name, p.state_id, p.project_type, p.status,
       p.capacity_kw, p.beneficiaries_estimate, p.commissioning_year,
       p.geom, p.data_status, p.dataset_id
FROM projects p
JOIN datasets d ON d.id = p.dataset_id AND d.status = 'active'
ORDER BY p.project_id, d.uploaded_at DESC, d.id DESC;
