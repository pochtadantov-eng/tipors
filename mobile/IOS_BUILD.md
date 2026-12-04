# iOS IPA (опционально, позже)

Сейчас в GitHub Actions крутится обычный **CI** (сборка API + typecheck mobile) — без Apple-секретов.

Когда понадобится именно `.ipa`:
1. Expo account + `EXPO_TOKEN` в GitHub Secrets
2. `eas build --platform ios` (см. раньше / Expo docs)
3. Apple Developer Program

Для «просто прогнать Actions» достаточно workflow `.github/workflows/ci.yml`.
