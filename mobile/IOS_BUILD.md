# iOS IPA

Реальный `.ipa` для устройства собирается через **EAS** и требует:

1. **Expo** — access token → GitHub Actions secret `EXPO_TOKEN`  
   https://expo.dev/settings/access-tokens  
   Repo: `pochtadantov-eng/tipors` → Settings → Secrets and variables → Actions
2. **Apple Developer Program** (платный) — сертификат + provisioning. Один раз локально:
   ```bash
   cd mobile
   npx eas-cli login
   npx eas-cli build -p ios --profile preview
   ```
   Войти в Apple, когда спросит — credentials сохранятся на Expo.
3. Запустить workflow **iOS IPA** (Actions → iOS IPA → Run workflow) или тег `ios-*`.

Готовый файл появится в **Artifacts** прогона (`pulse-ios-ipa`).

Без Apple Developer Program installable IPA сделать нельзя (ограничение Apple, не Expo).
