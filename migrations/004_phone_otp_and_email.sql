-- OTP challenges for phone ownership proof (never issue a session on phone alone).
CREATE TABLE IF NOT EXISTS phone_otps (
  id TEXT PRIMARY KEY,
  phone TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  purpose TEXT NOT NULL CHECK (purpose IN ('register', 'login')),
  attempts INT NOT NULL DEFAULT 0,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS phone_otps_phone_idx ON phone_otps (phone);
CREATE INDEX IF NOT EXISTS phone_otps_expires_idx ON phone_otps (expires_at);

-- Enforce unique emails (case-insensitive) when present.
CREATE UNIQUE INDEX IF NOT EXISTS profiles_email_lower_uidx
  ON profiles (lower(email))
  WHERE email IS NOT NULL;
