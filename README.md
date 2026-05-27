# Cam Auth — Face Authentication Web App

Web-приложение с аутентификацией по лицу через веб-камеру. Детекция и распознавание выполняются на клиенте (браузер), сервер — хранение пользователей и выдача JWT-токенов.

**Стек:** Vue 3 + Vuetify 3 + face-api.js (фронтенд) / Fastify + SQLite + JWT (бэкенд) / TypeScript (оба). Без Python.

---

## Возможности

| Функция | Описание |
|---------|----------|
| **Регистрация по лицу** | Захват лица через камеру → дескриптор (Float32Array из 128 чисел) сохраняется в БД |
| **Вход по лицу** | Камера → дескриптор → сравнение (Euclidean distance) со всеми в БД → JWT |
| **Вход по паролю** | Резервный метод: username + пароль (bcrypt) |
| **Авто-блюр** | Приложение замыливается через 3 секунды после ухода пользователя от камеры — защита от shoulder surfing |
| **Верификация личности** | На рабочей странице (dashboard) камера в режиме PiP постоянно проверяет, что в кадре именно тот пользователь, который вошёл |
| **JWT-аутентификация** | Access-токен (15 мин) + Refresh-токен (7 дней), ротация токенов |
| **Тёмная тема** | Vuetify 3 dark theme из коробки |

---

## Как это работает

### Регистрация

```
Пользователь → вводит username + password
             → камера включается, face-api рисует bounding box
             → кнопка «Capture Face» → computeFaceDescriptor()
             → POST /auth/register { username, password, faceDescriptor: number[128] }
             → сервер сохраняет в SQLite (пароль — bcrypt, дескриптор — JSON)
             → JWT → редирект на /dashboard
```

### Вход по лицу

```
Пользователь → камера включается, face-api детектит лицо в реальном времени
             → кнопка «Sign in with Face» → захват дескриптора
             → POST /auth/login { faceDescriptor: number[128] }
             → сервер: euclideanDistance(входящий, каждый в БД)
             → ближайшее совпадение с distance < 0.6 → JWT → /dashboard
```

### Защита от подглядывания (blur)

```
Камера видит лицо → no blur
Камера теряет лицо → таймер 3 секунды → blur(12px) на всю страницу
Камера снова видит лицо (и оно то же самое) → blur снимается мгновенно
```

### PiP-мониторинг на дашборде

```
Камера в правом верхнем углу (200×130px)
  → каждые 300 мс: face-api детектит лицо, вычисляет дескриптор
  → euclideanDistance(текущий дескриптор, сохранённый при входе) < 0.6 ?
    → да: статус «Face OK», блюр снят
    → нет: блюр остаётся (чужое лицо в кадре)
```

---

## Быстрый старт

### Требования

- **Node.js** ≥ 18
- **npm** ≥ 7 (для workspaces)
- Браузер с поддержкой WebRTC (`getUserMedia`) — Chrome, Firefox, Edge
- Веб-камера

### Установка

```bash
git clone <repo-url> cam_auth
cd cam_auth

# Установка всех зависимостей (backend + frontend)
npm install

# Копирование моделей face-api в public/models
npm run download-models
```

### Запуск

Два терминала:

**Терминал 1 — бэкенд (порт 3002):**
```bash
cd backend
npm run dev
```

**Терминал 2 — фронтенд (порт 5173):**
```bash
cd frontend
npm run dev
```

Открыть http://localhost:5173

### Альтернативно — из корня

```bash
npm run dev:backend   # терминал 1
npm run dev:frontend  # терминал 2
```

---

## Структура проекта

```
cam_auth/
├── package.json                     # Монорепо (npm workspaces)
├── scripts/
│   └── download-models.mjs          # Копирует модели из node_modules в public/
├── backend/
│   ├── package.json
│   ├── tsconfig.json
│   ├── data/                        # SQLite БД (создаётся автоматически)
│   └── src/
│       ├── index.ts                 # Fastify, CORS, JWT, /health
│       ├── db/
│       │   └── index.ts             # SQL.js: инициализация, схема, хелперы
│       ├── routes/
│       │   └── auth.ts              # Все эндпоинты /auth/*
│       ├── types/
│       │   └── sql.js.d.ts          # Декларации типов для sql.js
│       └── utils/
│           └── face.ts              # euclideanDistance()
├── frontend/
│   ├── package.json
│   ├── vite.config.ts               # Vite + Vuetify plugin + proxy /auth → :3002
│   ├── index.html
│   ├── public/models/               # Модели face-api (18 файлов, ~11 MB)
│   └── src/
│       ├── main.ts                  # Vue + Pinia + Router + Vuetify
│       ├── App.vue                  # Корень: применяет blur-фильтр
│       ├── components/
│       │   └── FaceCamera.vue       # Камера + детекция лица + захват дескриптора
│       ├── router/
│       │   └── index.ts             # /login, /register, /dashboard (+ auth guard)
│       ├── stores/
│       │   ├── auth.ts              # Pinia: состояние аутентификации, токены, дескриптор
│       │   └── facePresence.ts      # Composable: таймер блюра (3 секунды)
│       ├── utils/
│       │   └── face.ts              # euclideanDistance() для клиента
│       └── views/
│           ├── LoginView.vue        # Вход: вкладки Face / Password
│           ├── RegisterView.vue     # Регистрация + захват лица
│           └── DashboardView.vue    # Рабочая страница: таблица + PiP-камера
```

---

## API

Все эндпоинты доступны по `/auth`. В development-режиме Vite проксирует `/auth` → `http://localhost:3002`.

| Метод | Путь | Auth | Тело запроса | Ответ |
|-------|------|------|-------------|-------|
| `POST` | `/register` | — | `{ username, password, faceDescriptor: number[] }` | `{ accessToken, refreshToken, user }` |
| `POST` | `/login` | — | `{ faceDescriptor: number[] }` | `{ accessToken, refreshToken, user, faceDescriptor }` |
| `POST` | `/login/password` | — | `{ username, password }` | `{ accessToken, refreshToken, user, faceDescriptor }` |
| `POST` | `/refresh` | — | `{ refreshToken }` | `{ accessToken, refreshToken }` |
| `GET` | `/descriptor` | Bearer | — | `{ faceDescriptor: number[] \| null }` |
| `GET` | `/me` | Bearer | — | `{ user: { id, username, createdAt } }` |
| `POST` | `/logout` | — | `{ refreshToken? }` | `{ success: true }` |

**Порог распознавания:** `FACE_THRESHOLD = 0.6` в `backend/src/routes/auth.ts:8` и `frontend/src/views/DashboardView.vue:10`.

**JWT secret:** переменная окружения `JWT_SECRET` (по умолчанию `cam-auth-dev-secret`).

---

## База данных

SQLite через sql.js (чистый WASM, без нативных зависимостей). Файл: `backend/data/cam_auth.db`.

### Схема

```sql
CREATE TABLE users (
  id         TEXT PRIMARY KEY,        -- UUID
  username   TEXT UNIQUE NOT NULL,
  password   TEXT NOT NULL,           -- bcrypt hash
  descriptor TEXT,                    -- JSON-массив Float32Array(128)
  created_at TEXT NOT NULL            -- ISO 8601
);

CREATE TABLE refresh_tokens (
  id         TEXT PRIMARY KEY,        -- UUID
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token      TEXT UNIQUE NOT NULL,    -- UUID refresh-токена
  expires_at TEXT NOT NULL            -- ISO 8601
);
```

---

## Модели face-api

Модели (`tiny_face_detector`, `face_landmark_68`, `face_recognition`) копируются из пакета `@vladmandic/face-api` скриптом `npm run download-models`. Лежат в `frontend/public/models/` и загружаются браузером при первом открытии страницы с камерой.

Если модели не найдены — FaceCamera показывает ошибку загрузки.

---

## Настройка портов

- **Бэкенд:** `PORT` env (по умолчанию 3002)
- **Фронтенд (dev):** порт 5173 (Vite default)
- **Прокси:** `frontend/vite.config.ts` → `proxy: { '/auth': 'http://localhost:PORT' }`

При смене порта бэкенда обновите прокси в `vite.config.ts`.

---

## Возможные проблемы

| Проблема | Решение |
|----------|---------|
| **«No prebuilt binaries for better-sqlite3»** | Проект использует sql.js (WASM) — эта ошибка не должна возникать |
| **Камера не работает** | HTTPS или localhost обязателен для `getUserMedia`. Убедитесь, что открываете http://localhost:5173, а не file:// |
| **«Failed to load face models»** | Запустите `npm run download-models` — модели должны быть в `frontend/public/models/` |
| **Вход по лицу не распознаёт** | Порог `0.6` может быть слишком строгим для ваших условий освещения. Увеличьте `FACE_THRESHOLD` в `backend/src/routes/auth.ts` |
| **Блюр не срабатывает** | FaceCamera должна быть активна на текущей странице. На дашборде проверьте что камера в PiP работает |
| **Ошибка 500 при регистрации** | Пароль должен быть ≥ 6 символов, username ≥ 3 |

---

## Дальнейшее развитие

- **Liveness detection:** challenge-response (моргание, поворот головы), IR-камера, анализ текстуры
- **Загрузка нескольких снимков лица** при регистрации для повышения точности
- **Интеграция с WebAuthn/Passkeys** как второй фактор
- **Docker-контейнеризация**
