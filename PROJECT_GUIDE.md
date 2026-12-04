# JewelPro Project Guide

This guide describes the JewelPro frontend, backend, data flow, setup, security, and deployment. It contains no environment secrets.

## Stack

- **Frontend:** React 19, TypeScript, Vite 8, TanStack Query, React Compiler and Rolldown Babel plugin.
- **Backend:** Node.js 22.18+, Express 5, Mongoose 9, Zod.
- **Database:** MongoDB Atlas or a local MongoDB replica set. Docker Compose is optional for local MongoDB only.
- **Authentication:** Express sessions stored in MongoDB with `connect-mongo`; bcrypt password hashing; HTTP-only cookies; CSRF tokens; role/permission middleware; rate limits and audit logging.
- **Password-reset email:** Nodemailer over Gmail SMTP (`smtp.gmail.com`, port 465, TLS). Optional SMS uses Twilio REST API.
- **Deployment:** Vercel serves the Vite build and the Express app through `api/[...path].js`.

## Project layout

```text
api/                         Vercel catch-all API function
public/                      Static assets
src/
  app/                       React app shell, styles, QueryClient
  components/ui/             Shared UI components and icons
  features/auth/              Login, registration, reset-password, team UI
  features/catalogue/         Product cards, forms and display data
  features/modules/           Sales, inventory, purchases, reports screens
  features/preferences/       Theme/sidebar preferences
  hooks/                      Browser preference storage
  services/                   Typed API client and query keys
server/
  scripts/                    Create an owner and verify Mongo transactions
  src/config/                 Environment and cookie settings
  src/database/               Mongo connection and session store
  src/middleware/              Auth, permissions, CSRF, rate limits, health/errors
  src/models/                  Mongoose schemas and indexes
  src/modules/                 Authentication, products, sales and ERP APIs
  test/                        Authentication integration tests
docker-compose.yml             Optional local MongoDB replica set
vite.config.ts                 Vite configuration and local API proxy
vercel.json                    Vercel build/output and cache headers
```

## Request flow

```text
React browser → typed API client → /api/v1/... → Express middleware/routes
                                                   → Mongoose → MongoDB
```

Locally, Vite proxies `/api` to `http://localhost:4000`. On Vercel, `api/[...path].js` exports the Express application. The API authenticates and authorizes requests before reading or changing business data.

## Authentication and password reset

- Public registration creates the first Admin for a business. Admins can add Admin, Manager and Staff users; backend role policies assign permissions.
- Passwords are bcrypt hashes. Session IDs and session data stay server-side in MongoDB; the browser gets an HTTP-only cookie and stores no auth token in Local Storage or Session Storage.
- Sessions last eight hours. Production cookies are Secure and use the `__Host-` prefix. Mutating API calls require a session-bound CSRF token.
- Reset uses a six-digit, keyed-hash OTP that expires in 10 minutes, is single-use, and allows at most five incorrect attempts. Rate limiting and audit events protect the flow; a password reset invalidates existing sessions.
- Gmail settings are `EMAIL_USER` and `EMAIL_APP_PASSWORD` in `server/.env`. Create a Google App Password after enabling 2-Step Verification; do not use a regular Gmail password. No paid email provider or purchased domain is required. See [Google's App Password guide](https://support.google.com/accounts/answer/185833).
- Optional SMS requires `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and `TWILIO_FROM_NUMBER`. User phone numbers must use international E.164 form, e.g. `+919876543210`.
- Delivery errors remove the pending OTP and return an API error. SMTP credentials and OTP values are not logged.

## MongoDB and sales transactions

The API requires a MongoDB replica set. Use either Atlas or the optional Compose service. For local MongoDB, run `docker compose up -d mongo` from the project root and set:

```dotenv
MONGODB_URI=mongodb://127.0.0.1:27017/jewelpro?replicaSet=rs0
```

For Atlas, set its private cluster URI in `server/.env` and allow the development machine in Atlas Network Access. A sale transaction creates the sale, decrements inventory, and records stock movement atomically; failures roll the transaction back.

## Environment setup

Copy `server/.env.example` to `server/.env`. Configure `MONGODB_URI` and a unique `SESSION_SECRET` of at least 32 characters. `PORT` defaults to 4000 and `FRONTEND_ORIGIN` defaults to `http://localhost:5173`. Add Gmail or Twilio settings only when those delivery channels are required. Keep all actual `.env` files private and never commit their values.

## Run locally

Install workspace dependencies once from the root:

```powershell
npm install
```

Run the backend and frontend in separate terminals.

**Backend** from the root:

```powershell
npm run dev --workspace jewelpro-server
```

Or from `server/`: `npm run dev`.

**Frontend** from the root:

```powershell
npm run dev
```

Open the URL Vite prints, usually `http://localhost:5173/`. The API listens on port 4000 after MongoDB connects. If Vite reports that another process owns port 5173, reuse that server or stop it before restarting; do not use `--bypass-lock` to run duplicates.

Create an initial owner only if the database has no account. From `server/`, set `OWNER_EMAIL`, `OWNER_PASSWORD`, `OWNER_NAME`, and `BUSINESS_NAME` in the PowerShell environment, then run `npm run user:create-owner`.

## Useful commands

From the project root:

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start Vite frontend. |
| `npm run dev --workspace jewelpro-server` | Start Express API. |
| `npm run build` | Type-check and build frontend into `dist/`. |
| `npm run lint` | Run Oxlint. |
| `npm run verify:mongodb --workspace jewelpro-server` | Verify replica-set connectivity and sale transaction/rollback behavior. |
| `npm test --workspace jewelpro-server` | Run backend authentication integration tests on a development database. |

## Main API routes

- Health: `GET /api/v1/health/live`, `GET /api/v1/health/ready`
- Auth: `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `GET /api/v1/auth/me`, `POST /api/v1/auth/logout`
- Reset: `POST /api/v1/auth/password-reset/request`, `POST /api/v1/auth/password-reset/confirm`
- Team: `GET/POST /api/v1/auth/users` (Admin only)
- Products and sales: `GET/POST /api/v1/products`, `GET/POST /api/v1/sales`
- ERP reads: `/api/v1/customers`, `/suppliers`, `/purchases`, `/inventory`, `/dashboard`
- Inventory adjustment: `POST /api/v1/inventory/movements`

## Caching, storage and troubleshooting

TanStack Query caches API reads in memory (15-second stale time, five-minute garbage collection). Search filters use `sessionStorage`; theme/sidebar preferences use `localStorage`. Neither stores authentication tokens or business records. API responses are private/no-store and built Vite assets use immutable caching.

- **502 on `/api/v1/...`:** Start the backend and make sure MongoDB is reachable; the backend waits for MongoDB before listening.
- **`NOT_FOUND`:** The API has no homepage at `/`; check `/api/v1/health/live` or `/api/v1/health/ready`.
- **Gmail reset fails:** Check `EMAIL_USER` and `EMAIL_APP_PASSWORD`, then restart the API. Use an App Password.
- **Vite duplicate-process error:** Reuse the existing server or stop it before starting Vite again.

## Deployment

`vercel.json` builds the frontend; `api/[...path].js` exposes the Express API. Configure `MONGODB_URI`, `SESSION_SECRET`, exact `FRONTEND_ORIGIN`, and `NODE_ENV=production` in Vercel. Use Atlas or another hosted replica-set MongoDB service; Docker is for local development. Store Gmail/Twilio credentials in server environment settings, never in frontend variables.

More API and database setup details are in [server/README.md](server/README.md); the project overview is in [README.md](README.md).
