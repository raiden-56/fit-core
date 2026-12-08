# FITCORE — Gym & Fitness Management Platform

A multi-tenant SaaS that connects **gym owners, trainers and members** in one platform: memberships, classes, bookings, QR attendance, workout & nutrition plans, progress tracking, CRM, payments (Razorpay/UPI), invoices, automation, gamification and an AI fitness assistant.

```
fitcore/
├── server/   Node.js + Express REST API, Prisma (PostgreSQL), Socket.IO, cron automation
└── client/   React 19 + Vite + Tailwind v4, Framer Motion, React Three Fiber, Recharts
```

## Live demo (GitHub Pages)

**https://raiden-56.github.io/fit-core/** – open it and choose **Try as guest**, or sign in with any demo account below.

GitHub Pages only serves static files, so this copy has **no API or database**. It runs in **guest mode**: every screen is backed by snapshots of real API responses (`client/public/demo/*.json`), with dates rolled forward by whole weeks so the timetable always looks current. It is read-only – actions that would change data show a "not saved" notice, and sign-up, uploads, payments and file downloads need the real backend.

Guest mode also exists in the full app: anyone can click **Try as guest** on the website or the login page to explore a role without an account.

Rebuild and redeploy the demo:

```bash
cd server && npm run db:seed && npm start        # terminal 1: fresh demo data + API
cd client && npm run capture-demo                # terminal 2: refresh public/demo/*.json
npm run build:pages && npm run deploy:pages      # build for /fit-core/ and push to the gh-pages branch
```

## Demo accounts

After seeding, every account uses the password **`Demo@1234`** (the login page has one-click buttons):

| Role | Email | What to try |
|---|---|---|
| Super Admin | `superadmin@fitcore.app` | Approve the pending gym *Urban Athletics*, SaaS revenue, analytics, platform settings |
| Gym Owner | `owner@ironpulse.in` | Members & CRM, trainers, classes, attendance, payments, reports, billing |
| Trainer | `trainer@ironpulse.in` | Review the AI draft, workout builder, class rosters, member progress |
| Member | `member@ironpulse.in` | Book classes, log today's workout, nutrition, renew membership (demo checkout) |

Other seeded logins: `owner@zenflow.in`, `owner@beastmode.in`, `owner@urbanathletics.in` (pending gym), `kavya@ironpulse.in`, `rohan@ironpulse.in`, `ananya@zenflow.in`, `vikram@beastmode.in`, `member@zenflow.in`, `member@beastmode.in`.

The seed creates 3 approved gyms (+1 pending), 5 trainers, 20 members, 10 classes with ~330 sessions, 10 workout programmes (+1 AI draft), 15 exercises, membership plans, coupons, ~820 bookings, ~1,050 check-ins and ~120 payments with GST invoices. **Every seeded transaction is flagged `isDemo` and shows a “Demo” badge in the UI.**

## Local development

Requirements: **Node.js 20+**. PostgreSQL 14+ is required; if you don't have one, the repo can start a real PostgreSQL 17 for you (no install, no Docker).

```bash
# 1. API
cd server
npm install
cp .env.example .env            # defaults work for local dev
npm run db:local                # starts PostgreSQL 17 on :5433 (leave running in its own terminal)
npx prisma migrate deploy       # create tables
npm run db:seed                 # load demo data
npm run dev                     # API on http://localhost:4000

# 2. Web app (new terminal)
cd client
npm install
npm run dev                     # http://localhost:5173  (proxies /api and /socket.io to :4000)
```

Already have PostgreSQL (local, Docker, Neon, Supabase…)? Skip `db:local` and set `DATABASE_URL` in `server/.env`.

> **Windows note:** `db:local` copies the PostgreSQL binaries to `%LOCALAPPDATA%\fitcore-pg` on first run because Windows can't execute binaries in very deep folder paths; data lives there too.

### Tests

```bash
cd server && npm test     # 34 integration tests against a separate fitcore_test database (auto-migrated + seeded)
cd client && npm test     # component & formatting unit tests
```

The API suite covers authentication & refresh-token rotation, role permissions, **gym tenant isolation**, the membership purchase/renewal/freeze workflow, **concurrent overbooking and double-booking conflicts**, trainer availability, **Razorpay webhook signatures and idempotency**, the public API and AI safety behaviour.

## Integrations & what happens without keys

Every external integration is driven by environment variables. Nothing pretends to work when it isn't configured — the server logs `[email:skipped]` etc. and the UI says so.

| Integration | Env vars | Without keys |
|---|---|---|
| **Razorpay** (UPI, cards, net banking, wallets) | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | Development uses a clearly-labelled **demo checkout** (no money moves). In production, payments are disabled until keys are set. Use Razorpay **test keys** for sandbox payments. |
| **Cloudinary** uploads | `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Upload buttons return a clear error; every media field also accepts a pasted URL. |
| **Email** (SMTP) | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | Skipped and logged. In dev, invite/reset links are shown in the UI instead. |
| **SMS / WhatsApp** (Twilio) | `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_SMS_FROM`, `TWILIO_WHATSAPP_FROM` | Skipped and logged; in-app notifications always work. |
| **AI assistant** (Claude) | `ANTHROPIC_API_KEY`, `AI_MODEL` (default `claude-opus-5-5`) | A deterministic rules engine builds plans from the exercise library and answers common questions. Responses say which engine produced them. |
| **Google Calendar** | — | Trainers and members export an `.ics` calendar (import into Google Calendar). OAuth sync is not implemented. |

### Razorpay setup
1. Create keys in the Razorpay dashboard (test mode first) and set the three env vars.
2. Add a webhook → URL `https://<your-api>/api/payments/webhook`, events `payment.captured`, `payment.failed`, `refund.processed`, secret = `RAZORPAY_WEBHOOK_SECRET`.
3. Checkout verifies the signature client-side for instant UI, and the webhook is the source of truth; fulfilment is idempotent and transactional.

**Two separate ledgers:** `Payment.kind = SAAS` (gyms → FITCORE) and `MEMBERSHIP` (members → their gym). They have separate endpoints, separate invoice series (`FC-SAAS-…` vs `<GYM>-…`) and are never queried together.

## Architecture highlights

- **Tenant isolation** – every gym-owned row carries `gymId`. Gym staff never send a gymId; it comes from their JWT/user record, and `findOwned()` returns **404** for other tenants' rows so existence isn't leaked. Trainers only reach members assigned to them; members only their own data.
- **Auth** – bcrypt (12 rounds), 15-minute JWT access tokens held in memory, httpOnly refresh cookie with rotation, theft detection (re-use after a 30 s grace revokes every session), rate-limited auth routes.
- **RBAC** – role guard per route group plus a `Role → Permission` table (`requirePermission()`), editable by super admins.
- **SaaS plan gating** – member/trainer/branch limits and feature flags (`crm`, `equipment`, `ai`…) enforced server-side (`402 PLAN_LIMIT` / `FEATURE_LOCKED`).
- **Booking safety** – seats are claimed with a single atomic `UPDATE … WHERE bookedCount < capacity`; member and trainer time conflicts, trainer leave and availability are checked; waiting lists auto-promote.
- **Automation** (node-cron, idempotent, also runnable from *Super Admin → Settings → Automation*): class/PT reminders, membership & SaaS expiry reminders + expiry, stale checkout release, inactive follow-ups, birthdays, lead follow-ups, maintenance reminders, scheduled campaigns, recurring session generation.
- **Real-time** – Socket.IO pushes notifications, chat messages and live seat counts.
- **AI safety** – system prompt forbids diagnosis/medication/unsafe diets, health keywords trigger a "see a doctor" notice, and every AI plan is a draft hidden from members until a trainer approves it. Claude requests use structured JSON output and server-side refusal fallbacks.

## Production deployment

**Database** – any managed PostgreSQL (Neon, Supabase, Railway, Render, RDS).

**API → Render / Railway**
- Root directory `server`, build `npm install && npx prisma migrate deploy`, start `npm start`.
- Env: everything in `server/.env.example`, plus `NODE_ENV=production`, strong random `JWT_ACCESS_SECRET`/`JWT_REFRESH_SECRET`, `CLIENT_URL=https://<your-vercel-domain>`, `COOKIE_SECURE=true` (cross-site refresh cookie needs `SameSite=None; Secure`).
- Run a single instance with `ENABLE_CRON=true` (or one dedicated worker); jobs are idempotent if more run.
- `render.yaml` is included as a blueprint.

**Web → Vercel**
- Root directory `client`, framework Vite, build `npm run build`, output `dist`.
- Env: `VITE_API_URL=https://<your-api-domain>`.
- `client/vercel.json` rewrites all routes to `index.html` for client-side routing.

Optional seed on a fresh production DB: `npm run db:seed` (demo data – don't run on a live database; it wipes all tables).

## Performance notes
- Route-level code splitting (public site, each dashboard and the 3D scene are separate chunks); Three.js only loads on the home page and is skipped for `prefers-reduced-motion`, with fewer particles and no shadows on phones.
- Server-side pagination on large lists; Prisma indexes on every tenant/date filter.
- Images are lazy-loaded with graceful fallbacks; Cloudinary uploads are resized and auto-formatted (`q_auto,f_auto`), videos are capped at 1280px. Recommend H.264 MP4 ≤ 1080p, ~4 Mbps, for exercise videos.

See [`server/API.md`](server/API.md) for the full endpoint reference.
