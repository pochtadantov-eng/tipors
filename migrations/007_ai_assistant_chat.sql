-- Allow AI assistant conversations alongside dm/group.
ALTER TABLE conversations DROP CONSTRAINT IF EXISTS conversations_kind_check;
ALTER TABLE conversations
  ADD CONSTRAINT conversations_kind_check
  CHECK (kind IN ('dm', 'group', 'ai'));

-- Rename legacy welcome chat to the AI assistant slot.
UPDATE conversations
SET title = 'ИИ-ассистент', kind = 'ai'
WHERE title = 'Общий чат';

-- Ensure the bot profile exists for assistant replies.
INSERT INTO profiles (id, display_name, email, password_hash)
VALUES ('usr_pulse_ai', 'ИИ-ассистент', NULL, NULL)
ON CONFLICT (id) DO NOTHING;
