ALTER TABLE profiles ADD COLUMN IF NOT EXISTS username TEXT;

-- Unique among real accounts (NULL allowed until assigned).
CREATE UNIQUE INDEX IF NOT EXISTS profiles_username_lower_uidx
  ON profiles (lower(username))
  WHERE username IS NOT NULL;

-- Best-effort backfill from email local-part or display name.
UPDATE profiles
SET username = lower(
  regexp_replace(
    left(
      coalesce(
        nullif(split_part(email, '@', 1), ''),
        nullif(regexp_replace(display_name, '\s+', '_', 'g'), ''),
        id
      ),
      24
    ),
    '[^a-zA-Z0-9_]',
    '',
    'g'
  )
)
WHERE username IS NULL
  AND id <> 'usr_pulse_ai';

-- Disambiguate collisions by appending a short id suffix.
UPDATE profiles p
SET username = left(p.username, 20) || '_' || right(replace(p.id, 'usr_', ''), 6)
WHERE p.username IS NOT NULL
  AND p.id <> 'usr_pulse_ai'
  AND EXISTS (
    SELECT 1 FROM profiles o
    WHERE o.id <> p.id
      AND o.username IS NOT NULL
      AND lower(o.username) = lower(p.username)
      AND o.id < p.id
  );
