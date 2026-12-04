# iOS IPA + GitHub Actions

## Что нужно

1. Репозиторий на **GitHub** (Actions работают на GitHub; Origin сам по себе Actions не запускает — запушь mirror/`git remote` на GitHub).
2. Аккаунт [Expo](https://expo.dev) + `eas init` в папке `mobile`.
3. Apple Developer Program ($99/год).
4. Secrets в GitHub → Settings → Secrets and variables → Actions:
   - `EXPO_TOKEN` — токен с https://expo.dev/accounts/[you]/settings/access-tokens

Apple-сертификаты / App Store Connect лучше подключить **один раз в EAS** (`eas credentials`), а не класть `.p12` в GitHub.

## Локально

```bash
cd mobile
npm install
npx eas login
npx eas build:configure
# проставь extra.eas.projectId в app.json
EXPO_PUBLIC_API_URL=https://your-api.example.com npx eas build -p ios --profile production
```

Готовый `.ipa` скачается из Expo dashboard / `eas build:list`.

## GitHub Actions

Workflow: `.github/workflows/ios-ipa.yml`

- на каждый PR/push: `tsc` мобилки
- на `main` / `workflow_dispatch`: `eas build --platform ios` если есть `EXPO_TOKEN`

Ручной запуск: Actions → **iOS IPA** → Run workflow → profile `preview` или `production`.

## API URL в IPA

В `app.json` → `expo.extra.apiUrl` или `EXPO_PUBLIC_API_URL` на билде укажи **публичный HTTPS** бэкенда (не `127.0.0.1`).

## Важно

- IPA нельзя собрать на обычном Linux без EAS/macOS + подписи Apple.
- Для TestFlight: `eas submit -p ios` после production build.
