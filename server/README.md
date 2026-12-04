# JewelPro API

Express 5 and Mongoose API for JewelPro. MongoDB stores business records, server sessions, and rate-limit buckets. The same `MONGODB_URI` setting supports either a local replica set or MongoDB Atlas. Docker Compose is optional and only provides a convenient local database.

## Requirements

- Node.js 22.18 or newer
- Either Docker Desktop for the optional local database, or a MongoDB Atlas cluster
- A MongoDB replica set for transaction support (Atlas clusters are replica sets)

## Option A: local MongoDB with Docker Compose

From the repository root:

```powershell
Copy-Item server/.env.example server/.env
docker compose up -d mongo
```

The Compose service initializes a single-node replica set on `localhost:27017`. In `server/.env`, use:

```dotenv
MONGODB_URI=mongodb://127.0.0.1:27017/jewelpro?replicaSet=rs0
```

Docker is not required for the API or frontend when you already have a reachable MongoDB replica set.

## Option B: MongoDB Atlas

1. Create an Atlas cluster and a database user with read/write access to the JewelPro database.
2. Allow the development machine or deployment environment in the cluster's Network Access settings.
3. Copy the cluster connection string from Atlas and put it in `server/.env` as `MONGODB_URI`. Select the `jewelpro` database in the URI, for example:

   ```dotenv
   MONGODB_URI=mongodb+srv://<username>:<password>@<cluster-host>/jewelpro?retryWrites=true&w=majority
   ```

   Replace the placeholders with the Atlas values. URL-encode reserved characters in the password. Keep the URI private and never commit `.env` files.

The API checks the connection at startup/readiness and uses MongoDB transactions for sale and inventory writes. The Atlas deployment must be a replica-set cluster that supports transactions.

## Authentication and user management

- `POST /api/v1/auth/register` creates a business and its first Admin account. Registration and login establish a regenerated server-side session.
- `POST /api/v1/auth/login`, `GET /api/v1/auth/me`, and `POST /api/v1/auth/logout` manage sign-in, current identity, and session invalidation.
- `POST /api/v1/auth/password-reset/request` sends a short-lived one-time code to a registered email or phone. Email is sent to the email address stored on the matching user account by Nodemailer using Gmail SMTP (`smtp.gmail.com`, port `465`, secure TLS). `POST /api/v1/auth/password-reset/confirm` verifies the code and changes the password. Codes are stored only as keyed hashes, expire after 10 minutes, allow at most five wrong attempts, and are rate-limited. Password reset invalidates existing sessions.
- Registration and Admin team-member creation accept an optional phone in E.164 format (for example `+919876543210`) so the account can use SMS recovery. Email recovery is available for accounts that do not have a phone number saved.
- `GET/POST /api/v1/auth/users` lets Admins list accounts and create Admin, Manager, or Staff users for branches they manage. Manager and Staff permissions are assigned by role on the server. Existing `owner` accounts retain Admin access.
- Passwords use bcrypt hashes. Session IDs are held in HTTP-only cookies and session data lives in MongoDB with an eight-hour expiry. The browser stores no auth token in Local Storage or Session Storage.
- CSRF tokens are session-bound, returned with `no-store`, held in frontend memory, and required on state-changing requests. CORS permits the configured `FRONTEND_ORIGIN` with credentials; production cookies are Secure and use the `__Host-` prefix.
- Authentication audit events record registration, login success/failure, logout, session expiry/invalidation, team-account creation, and denied permissions. Account and IP values are keyed hashes; passwords, cookie values, and raw email/IP values are not logged.

### Password-reset delivery setup

Configure email and/or SMS in `server/.env`; credentials stay on the server. Gmail SMTP uses secure TLS on port 465:

```dotenv
# Email through Gmail SMTP
EMAIL_USER=your-gmail-address@gmail.com
EMAIL_APP_PASSWORD=your-16-character-google-app-password

# SMS through Twilio
TWILIO_ACCOUNT_SID=AC...
TWILIO_AUTH_TOKEN=...
TWILIO_FROM_NUMBER=+1...
```

For Gmail, enable 2-Step Verification on the Google account, then create an App Password in Google Account → Security → App passwords using the [Google App Password guide](https://support.google.com/accounts/answer/185833). Put that generated password in `EMAIL_APP_PASSWORD`; do not use the account's regular password. App Passwords require 2-Step Verification and may be unavailable on some managed or Advanced Protection accounts. No purchased domain or paid email provider is required. Restart the API after changing `server/.env`.

For SMS, configure a permitted Twilio sender and credentials. The login screen's **Forgot password?** flow sends the code and accepts the new password. If SMTP/SMS delivery fails, the API removes that OTP and returns an error instead of reporting success. SMTP credentials and OTP values are never logged.

Public registration creates a new business Admin. Only an Admin can add accounts to an existing business. New Admin, Manager, and Staff accounts do not receive broader permissions from client-submitted data.

## Configure and run

In either setup, keep the remaining values from `server/.env.example` or configure them for your environment. Set `SESSION_SECRET` to a unique random value with at least 32 characters. For production, set `NODE_ENV=production` and `FRONTEND_ORIGIN` to the exact frontend origin.

From the repository root, install the npm workspace dependencies:

```powershell
npm install
```

Create the initial owner account and start the API (run these commands from `server/`):

```powershell
cd server
$env:OWNER_EMAIL = "owner@yourstore.com"
$env:OWNER_PASSWORD = "use-a-unique-password-of-12-or-more-characters"
$env:OWNER_NAME = "Store Owner"
$env:BUSINESS_NAME = "Your Jewellery Store"
npm run user:create-owner
npm run dev
```

In another terminal from the repository root, start the React frontend with `npm run dev`. Vite proxies `/api` to the API on port 4000. Login rejects unknown emails and invalid passwords with the same generic response.

## Verify MongoDB and transaction support

After setting `server/.env` to either connection option, run from `server/`:

```powershell
npm run verify:mongodb
```

The verification script checks that MongoDB is reachable as a writable replica set. It calls the production sale handler with temporary sample products: first it verifies a rejected sale rolls back all partial writes, then it verifies a successful sale creates the sale, decrements inventory, and records a stock movement atomically. It removes its temporary records afterward. The script can be run before creating an owner account.

## Implemented routes

- `GET /api/v1/health/live` and `/ready`
- `GET /api/v1/auth/csrf`, `POST /login`, `GET /me`, and `POST /logout`
- `POST /api/v1/auth/register`
- `POST /api/v1/auth/password-reset/request` and `/confirm`
- `GET/POST /api/v1/auth/users` (Admin only)
- `GET/POST /api/v1/products`
- `GET/POST /api/v1/sales`
- `GET /api/v1/customers`, `/suppliers`, `/purchases`, `/inventory`, `/dashboard`
- `POST /api/v1/inventory/movements`

Business reads and writes are permission-checked and scoped to the signed-in business. Passwords are bcrypt hashed; sessions use HTTP-only cookies and Mongo-backed storage. Mutations require a session-bound CSRF token. API responses use `Cache-Control: private, no-store`.

## Authentication tests

With `server/.env` configured for the local replica set or Atlas, run from `server/`:

```powershell
npm test
```

The integration tests cover successful registration and login, hashed passwords, invalid credentials, expired sessions, unauthenticated requests, Staff denial for admin-only access, and Admin creation of scoped team accounts. They create uniquely named test accounts and remove their users, sessions, and audit records after the run. Use a development database for tests.
