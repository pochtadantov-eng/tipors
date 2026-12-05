# Pulse — мессенджер

Первый рабочий срез: **чаты + realtime + веб-клиент + мобильный клиент + изоляция по участникам**.  
Вход: **email + пароль**, затем **код из письма** (и при регистрации, и при каждом повторном входе).

Регистрация по **номеру телефона** только через **SMS OTP** (`/api/auth/phone/start` → `/api/auth/phone/verify`) и требует секреты Twilio:
`TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER`.
Пока они не заданы, phone signup отключён (так требует public security review).

Для email-кодов нужны секреты Resend: `RESEND_API_KEY` и опционально `EMAIL_FROM`.

## Запуск

```bash
npm install
env -u DATABASE_URL npm run dev
```

Открой `http://127.0.0.1:3847`.

## Что уже есть

- Регистрация и вход по номеру телефона
- Временная веб-версия для браузера
- Expo iOS-клиент
- Список чатов, создание чата, отправка сообщений
- Live-обновления сообщений
- Проверка членства на каждом чтении/записи
- Таблица `audit_events` (без текста сообщений — только метаданные)
- Postgres в проде (`cursor-app.json`), локально PGlite

## Архитектура (ответы)

### Звонки
WebRTC 1:1 (медиа P2P). Сервер только **signaling** (кто кому звонит) + **TURN** когда прямой канал не проходит. При 1000 пользователях звонки почти не грузят CPU приложения — грузит TURN при плохих сетях. Делать **после** стабильного чата.

### Уведомления
Сейчас: live в открытом клиенте (SSE). Дальше: Web Push (VAPID) в браузере, FCM/APNs в мобилках. Сервер хранит device tokens, шлёт «новое сообщение / входящий звонок», **не** полный текст если нужна приватность.

### Безопасность на пользователя
- TLS на входе
- Auth через телефон + пароль
- Каждое API: `requireIdentity` + проверка `conversation_members`
- Валидация тела (zod), лимит длины сообщения
- Audit без содержимого сообщений
- Rate limit на auth и stream
- Отзыв серверной сессии при logout
- Позже: E2EE и полноценный SMS/OTP-поток

### Отслеживание действий
- `audit_events`: profile, create conversation, send message (id + length)
- Логи сервера с ошибками
- Не логировать тела сообщений и токены

### Чтобы не сдохло на старте и на ~1000 людях
1000 онлайн для чата — это **один** нормальный Node + Postgres, не микросервисы.  
Держать: один процесс приложения, Postgres, SSE/WebSocket; Redis pub/sub — только когда появится несколько инстансов.  
Не ломать код: TypeScript, миграции SQL, узкие API, проверки членства, CI.

### Порядок фич
1. Чат + членство + audit (сейчас)
2. Поиск людей / DM
3. Web Push
4. Signaling + WebRTC звонки + TURN
5. E2EE по необходимости

## Скрипты

- `npm run dev` — порт 3847
- `npm run build` — сборка + migrate при наличии `DATABASE_URL`

## iOS IPA (Expo) + GitHub Actions

Папка `mobile/` — Expo/React Native клиент (регистрация/логин → Bearer token → чаты).

```bash
cd mobile
npm install --legacy-peer-deps
# укажи API:
# app.json → expo.extra.apiUrl = "https://your-backend"
npm start
```

Сборка IPA и Actions: см. **[mobile/IOS_BUILD.md](mobile/IOS_BUILD.md)**.

IPA собирается GitHub Actions workflow-ом и публикуется как unsigned `.ipa` для sideload.
