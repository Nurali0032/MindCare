# MindCare KZ — Backend API

Production-ready backend for **MindCare KZ**, a care-coordination platform
connecting patients, family members and doctors.

| Layer | Technology |
|---|---|
| Framework | NestJS 10 + TypeScript (strict) |
| Database | PostgreSQL 16 via Prisma ORM |
| Queues | Redis 7 + Bull (task reminders, push notifications) |
| Realtime | Socket.io (`/location` namespace for live GPS tracking) |
| Auth | JWT — access token 15 min, refresh token 30 days (rotated), SMS OTP login |
| Docs | Swagger / OpenAPI at `/docs` |
| Logging | Winston (colorized dev console, JSON files in production) |
| Security | Helmet, CORS allow-list, rate limiting 10 req/min, bcrypt password hashing |

---

## 1. Prerequisites

- **Node.js 20+**
- **Docker** + Docker Compose v2 (for PostgreSQL & Redis)
- npm 10+

## 2. Clone & install

```bash
git clone <repo-url> mindcare && cd mindcare/backend   # or the repo root in a monorepo
npm install
```

> `postinstall` automatically runs `prisma generate`.

## 3. Start infrastructure services

```bash
docker-compose up -d        # starts postgres + redis with healthchecks
```

Optionally run the backend itself in Docker too:

```bash
docker-compose --profile full up -d --build
```

## 4. Configure environment

```bash
cp .env.example .env
```

Then edit `.env` — **required values**:

```env
DATABASE_URL=postgresql://mindcare:mindcare@localhost:5432/mindcare?schema=public
JWT_ACCESS_SECRET=<random string ≥32 chars>
JWT_REFRESH_SECRET=<another random string ≥32 chars>
```

All variables are validated at startup with a Joi schema — the process
fails fast with a clear message if something is missing.

Generate strong secrets quickly:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

## 5. Run database migrations

```bash
npx prisma migrate dev          # creates tables + generates client
```

Useful extras:

```bash
npx prisma migrate deploy       # production migrations
npx prisma studio               # visual DB browser
```

## 6. Start development

Standalone:

```bash
npm run dev                     # nest start --watch (hot reload)
```

Inside the Turborepo monorepo root (backend + mobile together):

```bash
npm run dev                     # runs mobile + backend via Turborepo
```

The API listens on **http://localhost:3000**.

## 7. Swagger docs

Open **http://localhost:3000/docs**

- Click **Authorize** and paste your access token to call protected endpoints.
- Available only outside `NODE_ENV=production`.

## 8. Testing OTP login

In development the SMS provider is mocked — **the OTP is always `1234`**
and is printed to the log as `OTP for +77011234567: 1234`.

Full auth flow:

```bash
# 1. Register
curl -X POST http://localhost:3000/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"name":"Aisultan","phone":"+77011234567","role":"PATIENT","language":"kk"}'

# 2. Request OTP (dev code = 1234)
curl -X POST http://localhost:3000/auth/otp \
  -H 'Content-Type: application/json' \
  -d '{"phone":"+77011234567"}'

# 3. Login
curl -X POST http://localhost:3000/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"phone":"+77011234567","otp":"1234"}'
```

---

## Project structure

```
prisma/schema.prisma          # data model (User, Patient, FamilyMember, Task,
                              # Location, ActivityEvent, Notification)
src/
├── main.ts                   # bootstrap: helmet, CORS, swagger, shutdown hooks
├── app.module.ts             # global config, Bull, throttler, pipes/filters
├── common/                   # guards, decorators, interceptors, filters, DTOs
├── config/env.validation.ts  # Joi environment schema
├── logger/winston.config.ts  # winston transports
├── prisma/                   # global PrismaService module
└── modules/
    ├── auth/                 # register · otp · login · refresh · logout
    ├── users/                # profile · link-patient · my-patients · my-family
    ├── tasks/                # CRUD · done · recurrence · reminder cron
    ├── location/             # Socket.io gateway · latest/history REST
    ├── notifications/        # Bull queue · FCM/log push · inbox
    └── activity/             # feed · daily stats
```

## API overview

| Method | Route | Auth | Description |
|---|---|---|---|
| POST | `/auth/register` | – | Create account (returns tokens) |
| POST | `/auth/otp` | – | Send SMS OTP |
| POST | `/auth/login` | – | Login with phone + OTP |
| POST | `/auth/refresh` | – | Rotate tokens |
| POST | `/auth/logout` | JWT | Revoke session |
| GET/PATCH | `/users/me` | JWT | Profile read/update |
| PATCH | `/users/me/fcm-token` | JWT | Register push device |
| POST | `/users/link-patient` | JWT | Link family → patient |
| GET | `/users/my-patients` | FAMILY | Patients linked to me |
| GET | `/users/my-family` | PATIENT | Family linked to me |
| GET | `/tasks/:patientId` | JWT | List tasks (`?date=&done=&category=`) |
| POST | `/tasks` | FAMILY, DOCTOR | Create task (+reminder) |
| PATCH | `/tasks/:id` | JWT | Update task |
| PATCH | `/tasks/:id/done` | PATIENT | Complete task |
| DELETE | `/tasks/:id` | FAMILY, DOCTOR | Delete task |
| WS | `namespace /location` | JWT handshake | `update-location`, `subscribe-patient`, `location-updated` |
| GET | `/location/:patientId/latest` | JWT | Latest position |
| GET | `/location/:patientId/history?hours=24` | JWT | Position history |
| GET | `/notifications` | JWT | Paginated inbox |
| PATCH | `/notifications/:id/read` | JWT | Mark one read |
| PATCH | `/notifications/read-all` | JWT | Mark all read |
| GET | `/activity/:patientId` | JWT | Activity feed (`?page=&limit=`) |
| GET | `/activity/:patientId/stats?date=` | JWT | Daily stats |
| POST | `/safezone/:patientId/soft-notification-response` | PATIENT | Answer SafeZone check-in (`OKAY` / `NEED_HELP`) |
| GET | `/doctor/patients/:patientId/wandering-summary?days=30` | DOCTOR | Approved-link wandering/offline event summary |
| PATCH | `/doctor/patients/:patientId/risk-level` | DOCTOR | Set manual `LOW` / `MODERATE` / `HIGH` risk level |
| GET | `/analytics/overview?days=30` | JWT + admin allow-list | Aggregate, PII-free research overview |
| GET | `/health` | – | Liveness probe |

All responses use uniform envelopes:

```jsonc
// success
{ "success": true, "data": { /* ... */ }, "timestamp": "2026-08-25T10:00:00.000Z" }
// error
{ "success": false, "statusCode": 400, "message": "...", "timestamp": "...", "path": "/..." }
```

### WebSocket example

```js
import { io } from 'socket.io-client';

const socket = io('http://localhost:3000/location', {
  auth: { token: '<accessToken>' },
});

// family member watches a patient
socket.emit('subscribe-patient', { patientId: '<uuid>' });
socket.on('location-updated', (pos) => console.log(pos));

// patient device publishes position
socket.emit('update-location', {
  patientId: '<uuid>',
  lat: 51.1694,
  lng: 71.4491,
  accuracy: 12.5,
});
```

## Environment variables

| Variable | Default | Description |
|---|---|---|
| `NODE_ENV` | `development` | `development` \| `production` \| `test` |
| `PORT` | `3000` | HTTP port |
| `DATABASE_URL` | – | PostgreSQL connection string (**required**) |
| `REDIS_HOST` / `REDIS_PORT` / `REDIS_PASSWORD` | `localhost` / `6379` / – | Bull queue transport |
| `JWT_ACCESS_SECRET` | – | Access-token secret (**required**, min 32 chars) |
| `JWT_REFRESH_SECRET` | – | Refresh-token secret (**required**, min 32 chars) |
| `JWT_ACCESS_EXPIRES` | `15m` | Access TTL |
| `JWT_REFRESH_EXPIRES` | `30d` | Refresh TTL |
| `BCRYPT_SALT_ROUNDS` | `10` | bcrypt cost factor |
| `THROTTLE_TTL` / `THROTTLE_LIMIT` | `60000` / `10` | Rate limit window & requests |
| `CORS_ORIGINS` | localhost origins | Comma-separated allow-list |
| `TWILIO_ACCOUNT_SID` / `TWILIO_AUTH_TOKEN` / `TWILIO_FROM_NUMBER` | – | Production SMS OTP delivery |
| `FIREBASE_SERVICE_ACCOUNT_BASE64` | – | Base64 service-account JSON for FCM |

## Notes & design decisions

- **OTP-first auth**: registration stores an optional bcrypt-hashed
  password; day-to-day login uses phone + SMS OTP (dev code `1234`,
  Twilio in production).
- **Refresh rotation**: refresh tokens are stored as sha256 hashes;
  every `/auth/refresh` invalidates the previous pair.
- **Reminders are dual-path**: scheduled at creation time via Bull
  delayed jobs *and* swept by a per-minute cron safety net; deterministic
  job IDs make both idempotent.
- **Recurring tasks**: completing a DAILY/WEEKLY task creates the next
  occurrence inside the same transaction.
- **Doctors** have clinic-wide read oversight by design; patients see
  only their own data; family members only linked patients.
- **Rate limit**: global 10 req/min per IP (auth routes are stricter);
  `/health` and WebSocket traffic are exempt.
