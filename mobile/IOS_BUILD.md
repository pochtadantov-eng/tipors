# iOS IPA

Неподписанный device `.ipa` собирается на GitHub Actions (`keeprs`/`sms` pattern):
prebuild → xcodebuild без подписи → `Pulse-unsigned.ipa`.

Скачать: https://github.com/pochtadantov-eng/tipors/releases/tag/latest-ipa

## API с телефона

`127.0.0.1` с iPhone недоступен. Нужен публичный URL бэкенда Pulse:

1. Опубликуй веб-приложение Pulse (Cursor Publish) как **public**.
2. В приложении при ошибке подключения появится поле API — вставь этот URL  
   (или long-press на логотип).
3. Либо задай GitHub Variable `EXPO_PUBLIC_API_URL` и пересобери IPA.

Регистрация: страна + номер → Continue (без SMS-кода на этом срезе).
