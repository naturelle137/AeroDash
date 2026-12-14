-- Baseline table so a fresh database proves migrations ran; feature tables arrive with their features.
CREATE TABLE instance_meta (
  key   text PRIMARY KEY,
  value text NOT NULL
);

INSERT INTO instance_meta (key, value) VALUES ('schema_baseline', '1');
