# FITCORE API reference

Base URL: `/api`. JSON in/out. Money is always **paise** (integer). Authenticated requests send `Authorization: Bearer <accessToken>`; the refresh token is an httpOnly cookie on `/api/auth`.

Errors: `{ "error": { "code": "…", "message": "…", "details"?: [...] } }` – common codes: `UNAUTHORIZED`, `TOKEN_EXPIRED`, `FORBIDDEN`, `NOT_FOUND`, `BAD_REQUEST` (validation, with `details`), `CONFLICT`, `SCHEDULE_CONFLICT`, `CLASS_FULL`, `MEMBERSHIP_REQUIRED`, `SUBSCRIPTION_REQUIRED`, `PLAN_LIMIT`, `FEATURE_LOCKED`, `RATE_LIMITED`.

List endpoints accept `page` & `pageSize` and return `{ items, total, page, pageSize, pages }`.

## Auth – `/auth`
| Method | Path | Notes |
|---|---|---|
| POST | `/register` | `{ name, email, phone?, password, accountType: MEMBER\|GYM_OWNER, gymSlug? }` |
| POST | `/login` | `{ email, password }` → `{ accessToken, user }` + refresh cookie |
| POST | `/refresh` | rotates the refresh cookie |
| POST | `/logout` | |
| GET | `/me` | current user with gym/profile summary |
| PATCH | `/profile` | `{ name?, phone?, avatarUrl? }` |
| POST | `/change-password` | `{ currentPassword, newPassword }` (signs out other sessions) |
| POST | `/forgot-password` · `/reset-password` | email link flow |
| GET | `/invite/:token` · POST `/accept-invite` | trainer onboarding |

## Public – `/public` (no auth)
`GET /stats`, `/meta` (integration status), `/plans` (SaaS), `/specializations`, `/content`, `/testimonials`, `/gyms?q&city&category`, `/gyms/:slug`, `/trainers?q&category&minExp&maxPrice&minRating&day&sort`, `/trainers/:id`, `/classes?date&category&gymId`; `POST /newsletter`, `POST /contact`.

## Shared (any signed-in user)
`GET /notifications` · `POST /notifications/read-all` · `POST /notifications/:id/read` · `DELETE /notifications/:id`
`GET /messages/contacts` · `GET /messages/threads` · `GET /messages/:userId` · `POST /messages { to, body }` (contacts restricted by role/gym)
`POST /uploads?kind=image|video` (multipart `file`, Cloudinary)
`GET /tickets` · `POST /tickets` · `POST /tickets/:id/reply`
`POST /ai/chat { messages: [{role, content}] }`
`GET /calendar.ics` (member/trainer schedule)
`GET /specializations`

## Payments – `/payments`
| Method | Path | Notes |
|---|---|---|
| POST | `/webhook` | Razorpay webhook (raw body, `x-razorpay-signature`) |
| POST | `/verify` | `{ paymentId, razorpay_order_id, razorpay_payment_id, razorpay_signature }` |
| POST | `/failed` | record a cancelled/failed checkout |
| POST | `/demo-complete` | dev-only sandbox when Razorpay keys are absent |
| GET | `/:id/status` | |
| GET | `/invoices/:id/pdf` | payer, the gym's admins (membership) or super admins (SaaS) |

Checkout responses (from the endpoints that create them) look like `{ mode: 'razorpay'|'demo', paymentId, orderId, amount, keyId, description, prefill }`.

## Super admin – `/super-admin`
Dashboard & analytics: `GET /dashboard`, `GET /analytics`
Gyms: `GET /gyms?status&q`, `GET /gyms/:id`, `PATCH /gyms/:id`, `POST /gyms/:id/approve|reject|suspend|activate`, `PUT /gyms/:id/subscription`
Users: `GET /users?role&status&q`, `PATCH /users/:id/status`, `PATCH /users/:id/role`, `POST /users/:id/reset-access`, `GET /users/:id/history`
Trainers: `GET /trainers`
SaaS plans & subscriptions: `GET|POST /plans`, `PATCH /plans/:id`, `GET /subscriptions?status&expiring`
Finance (SaaS ledger only): `GET /payments`, `POST /payments/:id/refund`, `GET /commission`, `GET /reports/revenue.csv`
Configuration: `GET|PUT /settings/:key` (`general|website|commission|features`), `GET|POST /specializations`, `DELETE /specializations/:id`, `GET|POST /exercise-categories`, `GET|POST /exercises`, `PUT|DELETE /exercises/:id`, `GET /templates`, `PUT /templates/:key`, `GET /roles`, `PUT /roles/:name/permissions`, `GET /contact-messages`, `PATCH /contact-messages/:id`, `POST /announcements`
Audit & ops: `GET /audit-logs?action&gymId&actorId`, `POST /automation/run`

## Gym admin – `/admin` (tenant = the admin's gym)
Onboarding (work before approval): `GET /onboarding`, `POST /gym`, `POST /gym/submit`, `GET|PUT /gym`, `GET /billing`, `POST /billing/checkout { planId, billingCycle }`, `POST /billing/auto-renew`
Requires approved gym + active SaaS plan:
- `GET /dashboard`
- Branches: `GET|POST /branches`, `PUT|DELETE /branches/:id`
- Trainers: `GET /trainers`, `POST /trainers/invite`, `GET|PATCH /trainers/:id`, `POST /trainers/:id/approve`, `PUT /trainers/:id/availability`, `GET /leaves`, `PATCH /leaves/:id`
- Members: `GET /members?status=active|expiring|frozen|inactive&q&trainerId`, `GET /members/export.csv`, `POST /members`, `GET|PATCH|DELETE /members/:id`, `POST /members/:id/subscriptions` (front-desk sale), `POST /subscriptions/:id/freeze|unfreeze|cancel`
- Plans & coupons: `GET|POST /membership-plans`, `PUT|DELETE /membership-plans/:id`, `GET|POST /coupons`, `PUT|DELETE /coupons/:id`
- Classes: `GET|POST /classes`, `PUT|DELETE /classes/:id`, `GET /schedules?from&to`
- Bookings & attendance: `GET /bookings`, `PATCH /bookings/:id`, `GET /attendance?from&to`, `POST /attendance/check-in { memberId | qrCode }`
- Money (membership ledger): `GET /payments`, `POST /payments/:id/refund`, `GET|POST /expenses`, `PUT|DELETE /expenses/:id`, `GET /payroll?period`, `POST /payroll/:trainerId/pay`
- Reports: `GET /reports`, `GET /reports/export.xlsx`, `GET /reports/:type.csv` (`members|attendance|revenue|renewals|classes|trainers`)
- CRM (Professional+): `GET|POST /leads`, `PUT|DELETE /leads/:id`, `GET|POST /campaigns`, `POST /campaigns/:id/send`, `DELETE /campaigns/:id`
- Engagement: `GET|POST /challenges`, `DELETE /challenges/:id`, `GET /leaderboard`, `GET|POST /announcements`, `GET /reviews`
- Equipment (Professional+): `GET|POST /equipment`, `PUT|DELETE /equipment/:id`, `POST /equipment/:id/maintenance`
- Support desk: `GET /tickets`, `POST /tickets/:id/reply`, `PATCH /tickets/:id`

## Trainer – `/trainer`
Profile (works while pending approval): `GET|PUT /profile`, `GET /branches`
Requires ACTIVE trainer:
- `GET /dashboard`, `GET /earnings`, `GET /reviews`
- Availability & leave: `GET|PUT /availability`, `POST /leaves`, `GET /slots?date&duration`
- Classes: `GET|POST /classes`, `PUT|DELETE /classes/:id`, `POST /classes/:id/schedules`
- Schedule: `GET /schedule?from&to`, `GET /schedules/:id`, `PATCH /schedules/:id { action: cancel|reschedule|complete }`, `POST /schedules/:id/attendance { memberIds }`, `POST /schedules/:id/announce`, `PATCH /bookings/:id { status }`
- PT sessions: `GET /sessions?status`, `PATCH /sessions/:id { action: accept|reject|complete|cancel }`
- Members (assigned only): `GET /members`, `GET|PATCH /members/:id`, `POST /members/:id/measurements`, `GET /progress`
- Exercises: `GET /exercises?q&muscle&categoryId&difficulty`, `GET /exercise-categories`, `POST /exercises`, `PUT|DELETE /exercises/:id` (gym-owned only)
- Workouts: `GET /workouts?drafts`, `GET|PUT|DELETE /workouts/:id`, `POST /workouts`, `POST /workouts/:id/approve`, `POST /workouts/:id/assign { memberIds }`
- Nutrition: `GET|POST /nutrition`, `PUT|DELETE /nutrition/:id`, `POST /nutrition/:id/assign`
- AI drafts: `POST /ai/workout`, `POST /ai/nutrition` (nothing saved until the trainer saves)

## Member – `/member`
- `GET /dashboard`, `GET|PUT /profile`
- Trainers: `GET /trainers?…filters&favorites`, `POST /favorites/:trainerId` (toggle), `GET /trainers/:id/slots?date`
- PT: `GET|POST /sessions`, `POST /sessions/:id/pay`, `POST /sessions/:id/cancel`
- Classes: `GET /classes?date&category`, `POST /classes/:scheduleId/book` (→ `{ booking, checkout? }`), `POST|DELETE /classes/:scheduleId/waitlist`
- Bookings: `GET /bookings`, `POST /bookings/:id/cancel`, `POST /bookings/:id/pay`
- Workouts: `GET /workouts`, `GET /workouts/history`, `POST /workouts/log`, `POST /ai/workout-request`
- Nutrition: `GET /nutrition?date`, `POST /nutrition/log`, `DELETE /nutrition/log/:id`
- Progress: `GET /progress`, `POST /progress/measurements`, `DELETE /progress/measurements/:id`, `POST /progress/photos`, `DELETE /progress/photos/:id`
- Membership: `GET /membership`, `POST /membership/quote { planId, couponCode?, mode: new|renew|upgrade }`, `POST /membership/checkout`, `PATCH /membership/auto-renew`, `GET /payments`
- Attendance: `GET /attendance`, `POST /attendance/check-in { code: "FITCORE-GYM:<gymId>" }`, `POST /attendance/class-check-in { code: "FITCORE-CLASS:<scheduleId>" }`
- Gamification: `GET /leaderboard`, `GET /achievements`, `POST /challenges/:id/join`; reviews: `POST /reviews { trainerId? | classId?, rating, comment }`

## Real-time (Socket.IO)
Connect with `auth: { token: accessToken }`. Events: `notification`, `message`, `schedule:update`, `payment` (gym/platform rooms).
