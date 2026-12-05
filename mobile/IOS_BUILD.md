# iOS IPA

Неподписанный device `.ipa` собирается на GitHub Actions (`keeprs`/`sms` pattern):
prebuild → xcodebuild без подписи → `Pulse-unsigned.ipa`.

Скачать: https://github.com/pochtadantov-eng/tipors/releases/tag/latest-ipa

Прямая ссылка на файл:
https://github.com/pochtadantov-eng/tipors/releases/download/latest-ipa/Pulse-unsigned.ipa

Установка: Sideloadly / AltStore / ESign (нужен свой Apple ID для подписи на телефоне).

## API с телефона

В `app.json` уже прописан публичный бэкенд:
`https://male-figure.apps.grok.bot`

При ошибке подключения можно long-press на логотип и вставить другой URL.
Либо задай GitHub Variable `EXPO_PUBLIC_API_URL` и пересобери IPA.

Вход: email + пароль + код из письма (вкладки Вход / Регистрация / Сброс).
