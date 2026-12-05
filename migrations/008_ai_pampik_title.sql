UPDATE conversations
SET title = 'ИИ-Pampik'
WHERE kind = 'ai'
   OR title IN ('ИИ-ассистент', 'Общий чат');

UPDATE profiles
SET display_name = 'ИИ-ассистент'
WHERE id = 'usr_pulse_ai';
