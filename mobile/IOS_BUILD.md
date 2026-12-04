# iOS IPA

GitHub Actions собирает **неподписанный** device `.ipa` так же, как в `keeprs` / `sms`:

1. `expo prebuild` → нативный `ios/`
2. `xcodebuild` с `CODE_SIGNING_ALLOWED=NO`
3. Упаковка `Payload/*.app` → `Pulse-unsigned.ipa`
4. Артефакт прогона + релиз `latest-ipa`

Скачать: Actions → Build iOS IPA → Artifacts, либо  
https://github.com/pochtadantov-eng/tipors/releases/tag/latest-ipa

Установка: Sideloadly / AltStore / ESign (переподпись своим Apple ID).
