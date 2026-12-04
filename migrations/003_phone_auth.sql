-- Phone-number auth for the IPA client.
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS phone TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS profiles_phone_uidx
  ON profiles (phone)
  WHERE phone IS NOT NULL;
