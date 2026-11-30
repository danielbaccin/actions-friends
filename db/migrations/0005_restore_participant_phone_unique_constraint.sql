-- Restore a regular UNIQUE constraint for phone_normalized.
-- PostgreSQL permits multiple NULL values in a UNIQUE constraint, so imported
-- historical participants can keep a NULL phone while normal sale upserts work.
BEGIN;

DROP INDEX IF EXISTS participants_phone_normalized_unique;

ALTER TABLE participants
  ADD CONSTRAINT participants_phone_normalized_unique UNIQUE (phone_normalized);

COMMIT;
