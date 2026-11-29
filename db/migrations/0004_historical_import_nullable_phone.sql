-- Allow historical participants without a phone number.
-- Existing phone-based uniqueness remains for normal sales through a partial index.
BEGIN;
ALTER TABLE participants ALTER COLUMN phone DROP NOT NULL;
ALTER TABLE participants ALTER COLUMN phone_normalized DROP NOT NULL;
ALTER TABLE participants DROP CONSTRAINT IF EXISTS participants_phone_normalized_key;
DROP INDEX IF EXISTS participants_phone_normalized_key;
CREATE UNIQUE INDEX IF NOT EXISTS participants_phone_normalized_unique
  ON participants (phone_normalized)
  WHERE phone_normalized IS NOT NULL;
COMMIT;
