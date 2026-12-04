# JewelPro Jewellery ERP

A responsive jewellery ERP starter with secure email/password login, products, stock, sales, customers, suppliers, purchases, dashboard APIs, and a modular React interface. Business records come from MongoDB. The app has no demo credentials or browser-side authentication shortcut.

Authentication uses MongoDB-backed HTTP-only sessions. The first public registration creates a business Admin; Admins can add Manager and Staff accounts from the Team workspace. Session expiry returns the frontend to sign-in, and the browser does not persist auth tokens.

## Structure

```text
.
├── api/                         # Vercel serverless entry point
├── public/                      # Static files
├── server/
│   ├── scripts/                 # Initial owner provisioning
│   └── src/
│       ├── config/              # Environment and session settings
│       ├── database/            # Reused MongoDB connection and session store
│       ├── middleware/          # Auth, CSRF, permissions, limits, health, errors
│       ├── models/              # MongoDB business schemas and indexes
│       └── modules/             # Auth, catalogue, inventory, sales APIs
└── src/
    ├── app/                     # Shell, theme, QueryClient
    ├── components/ui/           # Shared UI primitives
    ├── features/                # Auth, catalogue, modules, preferences
    ├── hooks/                   # Browser preference/filter storage
    └── services/                # Typed API client and query keys
```

## Local setup

Requirements: Node.js 22.18 or newer and a MongoDB replica set. Docker is optional. Choose either the local Compose setup or MongoDB Atlas, following [server/README.md](server/README.md), then configure the API:

```powershell
Copy-Item server/.env.example server/.env
docker compose up -d mongo
```

For Atlas, put the Atlas URI in `server/.env` as `MONGODB_URI` instead; Docker is not needed. Set a unique random `SESSION_SECRET` of at least 32 characters, then install dependencies once from the repository root:

```powershell
npm install
```

Create the first owner account and start the API in one terminal:

```powershell
cd server
$env:OWNER_EMAIL = "owner@yourstore.com"
$env:OWNER_PASSWORD = "use-a-unique-password-of-12-or-more-characters"
$env:OWNER_NAME = "Store Owner"
$env:BUSINESS_NAME = "Your Jewellery Store"
npm run user:create-owner
npm run verify:mongodb
npm run dev
```

In another terminal at the project root:

```powershell
npm install
npm run dev
```

Vite proxies `/api` to `http://localhost:4000`. The database health indicator is available at `/api/v1/health/ready`. Product, inventory, and sales data require an authenticated owner account. Local sales and stock adjustments use MongoDB transactions, so MongoDB must run as a replica set; the included Compose service initializes one. Run `npm run verify:mongodb` from `server/` to check connectivity and exercise a sample transaction.

## Caching and browser storage

TanStack Query caches API reads in memory (15-second stale time, five-minute garbage collection) and invalidates affected records after writes. Search/category filters use `sessionStorage`; theme and sidebar preferences use `localStorage`. Neither storage mechanism holds authentication tokens or business records. API responses and sessions are marked private/no-store. Hashed Vite assets use immutable caching.

## Production deployment

Deploy the frontend and API together on Vercel. Configure `MONGODB_URI`, `SESSION_SECRET`, `FRONTEND_ORIGIN`, and `NODE_ENV=production`; use MongoDB Atlas or another replica-set MongoDB service. Set `FRONTEND_ORIGIN` to the exact deployed origin. Provision the initial owner using the same server environment variables listed above. Production cookies are Secure, HttpOnly, SameSite=Lax by default, and use the `__Host-` prefix.

See [server/README.md](server/README.md) for API setup and environment configuration.
Run `npm test` from `server/` to exercise registration, login, session expiry, and role access against your configured development MongoDB replica set.
