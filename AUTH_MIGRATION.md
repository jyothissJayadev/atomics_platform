# Agentic Bot setup and authentication migration

The migrated project contains the customer frontend, Express API, and platform admin. The first pass copied the application source, then the destination was reduced to account registration and login, company and team management, plans and Razorpay payments, support, and admin operations. The quotation, project, interior, vendor, execution, and Brain modules and their routes were removed. The source repository and its business data remain separate.

## Run locally

Use Node.js 22 and a new MongoDB database. The optional Compose file starts a local MongoDB bound to loopback. You can also configure an existing development server with a separate `agentic_bot` database.

```sh
npm ci
cp apps/backend/.env.example apps/backend/.env
cp apps/frontend/.env.example apps/frontend/.env
cp apps/admin/.env.example apps/admin/.env
docker compose up -d mongo
# Fill in the environment values before proceeding.
npm run seed:admin
```

After setup, run `npm run dev` from the repository root to start the frontend, backend, and admin together. Press Ctrl+C to stop all three.

| App | Local URL | Entry points |
|---|---|---|
| Customer | http://localhost:3000 | [Bootstrap](apps/frontend/src/main.jsx), [routes and session restore](apps/frontend/src/App.jsx), [account settings](apps/frontend/src/pages/settings/Settings.jsx) |
| API | http://localhost:5000 | [Express server](apps/backend/server.js), [route mounts](apps/backend/routes/index.js), `GET /health` |
| Platform admin | http://localhost:5173 | [Bootstrap](apps/admin/src/main.jsx), [routes](apps/admin/src/App.jsx), [route guard](apps/admin/src/auth/ProtectedRoute.jsx) |

### Configuration

- In the [API environment template](apps/backend/.env.example), set `MONGO_URI` and four distinct secrets for user access, user refresh, admin access, and admin refresh. Generate each separately with `openssl rand -hex 32`. Set `ADMIN_EMAIL` and an `ADMIN_PASSWORD` of at least 12 characters for the seed command. Set `CORS_ORIGIN` and `CORS_ADMIN_ORIGIN` to the exact browser origins.
- Set the same Google Web OAuth client ID in API `GOOGLE_CLIENT_ID` and [frontend](apps/frontend/.env.example) `VITE_GOOGLE_CLIENT_ID`. Add the customer origin to that client's authorized JavaScript origins. The frontend sends a Google ID credential to Express. This flow uses the client ID for audience verification.
- To complete new-user registration, configure `METAWHATSAPP_API_KEY`, `WHATSAPP_PHONE_NUMBER_ID`, and a Meta WhatsApp `otp_verification` template that accepts the code in the body and button. Phone collection currently expects an Indian mobile number. `WHATSAPP_DEFAULT_COUNTRY_CODE` defaults to `91`.
- In the [admin environment template](apps/admin/.env.example), point `VITE_API_BASE_URL` at the API origin without a path and `VITE_CLIENT_URL` at the customer origin. In the customer frontend, `VITE_API_URL` ends in `/api`.
- For checkout, set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET`. Register the reachable backend endpoint `/api/plan/webhook` for the payment events. Start with test-mode credentials. Resend variables enable payment and expiry email. R2 variables enable optional support screenshots.

## User login and registration

1. [Login](apps/frontend/src/pages/auth/login.jsx) renders [GoogleButton](apps/frontend/src/components/GoogleButton.jsx). `POST /api/auth/google-login` receives the Google ID credential as `{token}`. The [auth controller](apps/backend/controllers/auth/auth.controller.js) verifies its audience and requires a verified email. If the account has a stored Google subject, that subject must match.
2. Existing users receive `LOGIN_SUCCESS`, basic profile data, and application tokens. The frontend sets its Redux session, fetches `GET /api/auth/me`, then opens Profile or returns to a pending Studio invite.
3. First-time users receive `NEW_USER`. [Register](apps/frontend/src/pages/auth/Register.jsx) collects a phone number. `POST /api/auth/request-phone-verification` takes `{phone, googleCredential}`. The backend re-verifies the Google credential, binds the pending request to that identity, and sends a four-digit code via [WhatsApp](apps/backend/services/whatsapp.service.js). The code is valid for ten minutes with a 60-second resend cooldown.
4. `POST /api/auth/verify-phone-otp` takes `{requestId, code}`. A stored request permits five incorrect attempts. The correct code consumes the request and creates a [User](apps/backend/models/User.js) with verified phone and Google identity, starts free-plan provisioning, and returns a token pair. Registration then clears the temporary browser state.
5. `POST /api/auth/request-login-otp` and `POST /api/auth/verify-login-otp` provide an existing-account fallback at the API level. The backend holds the code in memory for ten minutes with three attempts and displays it in the admin OTP monitor for manual delivery. The customer login screen uses Google.

### Access and refresh tokens

| Session | Access | Refresh |
|---|---|---|
| Customer | Two hours, signed with `JWT_ACCESS_SECRET` | Seven days, signed with `JWT_REFRESH_SECRET`. The database holds up to eight sessions per user. `POST /api/auth/refresh-token` atomically rotates one session. `POST /api/auth/logout` revokes it. |
| Platform admin | 15 minutes, signed with `ADMIN_ACCESS_SECRET` | Seven days, signed with `ADMIN_REFRESH_SECRET`. `POST /admin/refresh` replaces the single admin refresh token. The admin sign-out clears the browser session. |
| Impersonation | 30 minutes, signed as a user with the admin actor recorded | No refresh token. The admin hands over the short-lived access JWT using a URL fragment and records an audit entry. |

The browser apps use separate local-storage keys and make protected requests with `Authorization: Bearer <accessToken>`. The frontend Axios client queues requests around refresh and uses Web Locks across tabs when supported. Admin refresh queues requests within the current tab. Previously issued access tokens remain valid until expiry. The Google ID credential is separate from both application JWTs.

[JWT issuance and storage](apps/backend/utils/token.js) · [Customer API client](apps/frontend/src/Api/api.js) · [Admin API client](apps/admin/src/api/api.js) · [User middleware](apps/backend/middleware/auth.middleware.js) · [Admin middleware](apps/backend/middleware/adminAuth.middleware.js) · [Auth routes](apps/backend/routes/auth.js)

## Company and team

The data model calls a company a **Studio**. A signed-in user can create a Studio from **Settings → Studio**. The creator is the owner and gets the Studio `admin` role. This membership is separate from platform-admin credentials. The other team roles are `designer` and `viewer`, retained to preserve existing membership records.

| Flow | API under `/api/studio` |
|---|---|
| Create, view and edit Studio details | `POST /`, `GET /`, `PATCH /` |
| Manage members and invitations | `GET /members`, `POST /invite`, `PATCH /members/:userId/role`, `DELETE /members/:userId`, `DELETE /invites/:inviteId` |
| Accept or decline an invitation | `GET /my-invites`, `POST /invite/accept`, `POST /invite/decline` |
| Look up an existing tokenized invitation | `GET /invite/info?token=…` |
| Leave the Studio | `POST /leave` |

A Studio admin can invite an account that already registered. Invitations expire after seven days. The intended recipient uses **Settings → Requests** to accept or decline. Legacy email-link invitations check that the signed-in email matches their recipient. Owners and the last admin are subject to the membership rules in the Studio controller.

[Studio settings](apps/frontend/src/pages/settings/components/StudioSection.jsx) · [Team settings](apps/frontend/src/pages/settings/components/TeamSection.jsx) · [Requests](apps/frontend/src/pages/settings/components/RequestsSection.jsx) · [Studio routes](apps/backend/routes/studio.routes.js) · [Membership and invitation controller](apps/backend/controllers/studio.controller.js)

## Plans, payments and platform admin

Free accounts can create a Studio. The free tier has no teammate seats. The Studio and Agency tiers allow 5 and 15 members respectively, including the owner. Pending invitations count toward the seat limit. Members use the owner's current plan.

**Settings → Billing** opens Razorpay checkout. `POST /api/plan/checkout` creates a provider order from the server's price table and stores the user, tier, order ID, amount, and currency. `POST /api/plan/verify` checks the signed order/payment identifiers against that stored order and activates its tier for the account. The webhook checks the signed raw event and matches the recorded amount and currency. Admin can see payment history and adjust a plan through the Plans page. The app also retains `GET /api/plan` and `POST /api/plan/cancel`.

Platform administrators sign in with email and password through `POST /admin/login`. Passwords are bcrypt-hashed and the admin profile excludes the password and refresh token. Accounts are provisioned through `npm run seed:admin`. The admin can manage users and plans, view payments, monitor fallback login codes, handle support tickets and inspect error logs. Studio admins authenticate through the customer frontend.

[Plan limits and prices](apps/backend/config/planLimits.js) · [Billing and checkout UI](apps/frontend/src/context/PlanContext.jsx) · [Payments and webhook](apps/backend/controllers/plan.controller.js) · [Admin auth](apps/backend/controllers/auth/adminAuth.controller.js) · [Admin routes](apps/backend/routes/admin.js) · [Admin Plans and Payment History](apps/admin/src/pages/plans/Plans.jsx)

## Acceptance checks

1. Run `npm test` and `npm run build -w apps/frontend -w apps/admin`. Start the apps and confirm `GET /health` returns a connected database.
2. Register two Google accounts with WhatsApp OTP and check returning login. Exercise refresh rotation, customer logout, and the separation between platform-admin and customer tokens.
3. Create a Studio, confirm free-tier invitations are gated, and grant the owner a Studio plan in the admin interface or through Razorpay test mode. Invite the second account, accept in Requests, and check its assigned role.
4. Complete a Razorpay test checkout and verify both the customer's Billing page and the admin Payment History. For deployment, use new signing secrets and register the deployed browser and webhook origins. Existing identity and billing data can be migrated separately by preserving IDs across Users, Studios, StudioMembers, Invitations, Plans, and Payments.

This migration uses browser local storage for tokens and process-local OTPs and rate limits. A production cutover should account for multi-instance OTP delivery, admin session revocation, and live provider testing.
