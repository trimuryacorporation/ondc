# Trimurya ONDC Food Delivery Buyer App

Trimurya Corporation Pvt. Ltd. is building a customer-facing Buyer Network Participant for ONDC Food & Beverage (`ONDC:RET11`). The current project stack is **React.js + Vite + Tailwind CSS + HTML** for the website, and **Node.js + Express + MongoDB** for the API and database.

## Phase 1 project structure

```text
frontend/customer-website/
  index.html
  vite.config.js
  src/
    main.jsx
    App.jsx
    index.css
backend/
  scripts/seed-superadmin.js
  scripts/seed-staff.js
  src/
    app.js
    server.js
    auth/
      middleware.js
      token.js
    routes/
      auth.js
      staff.js
    config/env.js
    database/mongodb.js
  .env.example
docs/
  ondc-spec-review.md
  deployment.md
```

- `frontend/customer-website`: React single-page website, served by Vite. `index.html` is the HTML entry point and Tailwind CSS v4 is connected through its Vite plugin.
- `frontend/customer-website/src/App.jsx`: interactive search, cuisine selection, Bhubaneswar/Cuttack selector, responsive menu, basket panel, and live API status.
- `backend`: JavaScript Node.js REST API using Express and the official MongoDB Node.js driver. The API starts even if MongoDB is temporarily unreachable and retries the connection in the background.
- `backend/src/integrations/ondc/`: RET11 configuration, SDK-based signing, registry key lookup, signed search, callback verification, and MongoDB persistence.
- `docs/ondc-spec-review.md`: official contract/version notes, implemented scope, and the external onboarding inputs still required.

The integration sends no requests until the actual ONDC participant keys, HTTPS callback URL and verified city-code mapping are configured. It never displays fabricated seller data.

## Requirements

- Node.js 22.12+ (your installed Node 24.14 meets this requirement)
- npm 10+
- MongoDB Community Server running locally, or a MongoDB Atlas connection string

## Install in PowerShell

Run from the repository root. Use `npm.cmd` in PowerShell when script execution policy blocks `npm.ps1`:

```powershell
npm.cmd install --prefix frontend/customer-website
npm.cmd install --prefix backend
```

Set `MONGODB_URI` in `backend/.env`. For local MongoDB:

```env
MONGODB_URI=mongodb://127.0.0.1:27017/trimurya_food
```

The API also reads `PORT`, `CORS_ORIGIN` and `NODE_ENV` from this file. Never put database passwords, ONDC signing keys or payment secrets in frontend code or commit `.env` files.

## Start locally

Open two VS Code terminals. In the backend terminal:

```powershell
cd backend
node server.js
```

In the frontend terminal:

```powershell
cd frontend/customer-website
npm run dev
```

- Website: `http://localhost:3000` (if occupied, Vite automatically uses the next free port and prints the URL in CMD)
- API liveness: `http://localhost:4000/api/health/live`
- API readiness + MongoDB: `http://localhost:4000/api/health`
- Vite proxies `/api` and `/ondc` to Express, so the site and secure staff cookies continue to work if Vite moves to another local port.

## Staff login setup

Staff login routes are `/superadmin/login`, `/admin/login`, and `/rider/login`.

The three requested staff accounts are seeded with `npm.cmd run seed:staff --prefix backend`; their emails are `superadmin@trimurya.com`, `admin@trimurya.com`, and `rider@trimurya.com`. Their shared initial password is read from `STAFF_DEFAULT_PASSWORD` in `backend/.env`. This seed upserts these three accounts, so rerunning it resets their password to that configured value. MongoDB assigns each account its own `_id`. Passwords are stored as bcrypt hashes and staff sessions use an HTTP-only cookie. Do not commit `.env` or share its values.

Customer phone sign-in remains reserved for the authentication phase; the customer OTP endpoint reports a clear error until an SMS provider is configured.

The readiness endpoint returns HTTP 200 only when MongoDB is connected; otherwise it returns HTTP 503 with `database: "disconnected"`. Start MongoDB before the API for a healthy response.

The website sends signed B2C RET11 discovery searches through `POST /api/ondc/search` and reads asynchronously received catalogues from `GET /api/ondc/search/:transactionId`. `POST /ondc/on_search` accepts callbacks only after signature verification and transaction matching. Search requires the actual onboarding configuration and official city codes; until then `/api/ondc/status` indicates it is not ready and the API does not send a fake or unsigned request. See [ONDC integration status](docs/ondc-spec-review.md).

Super Admin can create and enable/disable Admin and Rider accounts from the database-backed `/superadmin` workspace. Admin sees live ONDC transaction and callback counts; Rider sees their authenticated profile. The current staff roles do not claim delivery tasks because this project is a buyer app and must respect seller/logistics fulfillment ownership.

## Phase checklist

- [x] Replaced the logistics project with the food buyer app.
- [x] Changed the website from Next.js to React + Vite + Tailwind CSS + HTML.
- [x] Changed the API from TypeScript to JavaScript Node.js + Express.
- [x] Added MongoDB driver connection handling and database-aware health checks.
- [x] Kept the redesigned UI and the honest “catalogue not connected” state.
- [x] Connected search, city and cuisine controls to React state and the Express API.
- [x] Added live API/database status, mobile menu, basket panel and sign-in feedback.
- [x] Added role-based Admin, Rider and Super Admin login pages and protected workspaces.
- [x] Added secure Super Admin seed and Admin/Rider account creation.
- [x] Seeded Super Admin, Admin and Rider accounts in the MongoDB `ondc.user` collection.
- [x] Connect MongoDB Atlas and verify all three staff logins against the database.
- [x] Review current ONDC B2C Retail version, RET11 domain, official gateway/registry endpoints and signing guidance.
- [x] Add signed RET11 discovery and verified/idempotent `on_search` callback handling.
- [x] Make Super Admin-managed Admin/Rider accounts dynamic and database-backed.
- [ ] Complete ONDC participant onboarding and configure actual secrets/official city codes.
- [ ] Retrieve and pin the full RET11 1.2.5 API contract and scenario artifacts; validate discovery in ONDC Workbench.
- [ ] Implement and validate order lifecycle, payments, support, ratings, reports and production monitoring.
# ondc
