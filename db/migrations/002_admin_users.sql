-- Per-user admin accounts. Replaces the single shared ADMIN_PASSWORD (which now only
-- authorises creating the first admin, while this table is empty).
--   role: 'admin'  = manage datasets and accounts
--         'editor' = upload, publish, revoke and restore datasets
--   session_version: bumped on disable, role change and password change/reset, which
--         invalidates every session issued before (the cookie carries the version).
CREATE TABLE IF NOT EXISTS admin_users (
  id                  serial PRIMARY KEY,
  email               text NOT NULL,
  name                text NOT NULL,
  role                text NOT NULL CHECK (role IN ('admin', 'editor')),
  password_hash       text NOT NULL,
  session_version     integer NOT NULL DEFAULT 1,
  created_at          timestamptz NOT NULL DEFAULT now(),
  created_by          text,
  password_changed_at timestamptz NOT NULL DEFAULT now(),
  last_login_at       timestamptz,
  disabled_at         timestamptz
);

-- Emails are stored lower-cased by the app; the index also guards against case variants.
CREATE UNIQUE INDEX IF NOT EXISTS admin_users_email_key ON admin_users (lower(email));
