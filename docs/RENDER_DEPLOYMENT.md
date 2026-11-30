# Deploy Opex Logistics on Render

This repository can run either as its existing Vercel project or as a Render Node web service. Render runs `server.js`, which serves the static HTML/CSS/JS site and adapts the existing API handlers under `/api/*`. The API handlers and Supabase business logic are shared between both hosts.

## Deploy from the Blueprint

1. Push this repository to GitHub and create a new Blueprint in Render, selecting the repository and its `render.yaml` file.
2. Render creates the `opex-logistics` web service. The Blueprint uses Node.js 20 or newer, runs `npm install` and `npm start`, and checks `/healthz` for readiness.
3. Set the service's server-only environment variables in Render's Environment page. Copy the required values from `.env.example`; do not commit real secrets. The `sync: false` entries are intentionally prompted for during Blueprint setup.
4. Deploy, then open the assigned `onrender.com` URL. The service serves `/`, `/admin/`, extensionless HTML routes such as `/register`, and the `/api/*` endpoints.

`PORT` is supplied by Render and is read by the server automatically. It binds on `0.0.0.0`. `/healthz` is a process health check and does not require Supabase credentials.

## Required and optional environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `SUPABASE_URL` | Yes | Supabase project URL used by API routes. |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | Server-only Supabase service-role key. Never expose it in browser code. |
| `CRON_SECRET` | Yes for scheduled income sweeps | Secret accepted by `GET` or `POST /api/cron`, supplied as `x-cron-key` or query parameter `key`. |
| `MGM_PROXY_URL` | Only for MGM Pay | HTTPS URL of the authenticated cPanel PHP relay. |
| `MGM_PROXY_SHARED_SECRET` | Only for MGM Pay | Shared secret matching the relay's `PROXY_SHARED_SECRET`. |
| `MGM_PAY_BASE_URL` | Only for MGM Pay | Sandbox: `https://api.mgm-paysandbox.com`; production: `https://api.mgm-pay.com`. |
| `MGM_PAY_MERCHANT_NO` | Only for MGM Pay | MGM Pay merchant number. |
| `MGM_PAY_APP_ID` | Only for MGM Pay | MGM Pay API AppId. |
| `MGM_PAY_COLLECTION_KEY` | Only for MGM Pay | MGM Pay collection signing key; also used to verify deposit callbacks. |
| `MGM_PAY_PAYOUT_KEY` | Only for MGM Pay | MGM Pay payout signing key; also used to verify withdrawal callbacks. |
| `MGM_PAY_DEPOSIT_NOTIFICATION_URL` | Only for MGM Pay | Public HTTPS callback URL, e.g. `https://your-service.onrender.com/api/webhooks/mgm?type=deposit`. |
| `MGM_PAY_WITHDRAWAL_NOTIFICATION_URL` | Only for MGM Pay | Public HTTPS callback URL, e.g. `https://your-service.onrender.com/api/webhooks/mgm?type=withdrawal`. |
| `MGM_PAY_SUCCESS_REDIRECT_URL` | Only for MGM Pay | Customer return URL after checkout. |

Set all MGM values before enabling gateway processing. The existing secure withdrawal default remains review mode; an MGM acceptance response is not proof of settlement. Keep the cPanel relay on HTTPS and replace its shared-secret placeholder before use.

After the Web Service has all required MGM variables, an administrator can switch **Deposit processing mode** in Admin → Settings between manual bank transfer and automatic MGM Pay checkout. Manual bank transfer remains the default. The automatic option is disabled until the server confirms the gateway configuration is complete; member deposits then open the returned HTTPS checkout URL and are credited only after the verified callback.

## Scheduled income sweep

The app exposes a protected `GET`/`POST /api/cron` endpoint, but the web-service Blueprint intentionally does not create a separate paid cron service or schedule. Configure an external scheduler (or a Render Cron Job if your plan supports it) to call this URL at the cadence your business rules require. Send `x-cron-key: <CRON_SECRET>`; avoid putting the secret in publicly logged URLs. Verify successful runs in the admin cron history.

## Local smoke test

```sh
npm install
npm start
```

Then check `http://localhost:10000/healthz`, `http://localhost:10000/`, and `http://localhost:10000/api/route-that-does-not-exist` (the last should return a JSON 404). For local development with automatic restarts, use `npm run dev:render`.
