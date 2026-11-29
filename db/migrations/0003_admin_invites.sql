-- Actions Friends - one-time admin invitations
BEGIN;

CREATE TABLE admin_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(160) NOT NULL,
  email varchar(254) NOT NULL,
  email_normalized varchar(254) NOT NULL,
  role varchar(20) NOT NULL CHECK (role IN ('owner', 'admin')),
  token_hash char(64) NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  accepted_at timestamptz,
  created_by_admin_id uuid NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_admin_invites_email ON admin_invites(email_normalized);
CREATE INDEX idx_admin_invites_expiry ON admin_invites(expires_at);

COMMIT;
