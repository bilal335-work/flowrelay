<img src="docs/logo.svg" alt="FlowRelay logo" width="56" />

# FlowRelay

A self-hosted webhook relay with retries, filtering, field mapping, and dead-letter replay for small teams.

When an internal receiver restarts, hits a 503 blip, or throws a 502 gateway error, upstream webhooks usually vanish unless you inspect raw server logs or stand up Redis and Kafka. FlowRelay sits in front of your receivers on a single Node server: it verifies HMAC-SHA256 signatures, stores the raw headers and JSON body in SQLite, evaluates per-destination filter and field-mapping rules, delivers with exponential backoff, and parks exhausted jobs in a dead-letter queue you can replay in one click.

The seeded demo workspace (**Northfield Millwork**) uses fictional cabinetry and lumber order data routed to three built-in simulated receivers, so you can watch `200 OK`, `503 -> 200` retry recovery, and `502 -> Dead letter -> Manual replay` live without external API keys. You can also create a separate workspace at `/signup`.

Live demo: [flowrelay.bilalworkfolio.me](https://flowrelay.bilalworkfolio.me)

## Screenshots

All captures come from the live app.

### Landing page

![FlowRelay landing page](docs/screenshots/landing-page.png)

### Sign in and workspace auth

![FlowRelay split-screen sign-in page](docs/screenshots/login.png)

### Overview dashboard

![FlowRelay overview dashboard with five-stage delivery pipeline, delivery health, and quick test webhook strip](docs/screenshots/dashboard.png)

### Event inspector

![FlowRelay event inspector showing packet trace, raw JSON payload, and delivery attempt logs](docs/screenshots/event-inspector.png)

### Dead letter queue

![FlowRelay dead letter queue showing parked HTTP 502 deliveries and one-click replay](docs/screenshots/dead-letters.png)

### Endpoint settings and routing rules

![FlowRelay endpoint settings showing signing secret controls, destination filter rules, and field mappings](docs/screenshots/endpoint-settings.png)

### Test sender

![FlowRelay test sender with scenario presets and live delivery trace](docs/screenshots/test-sender.png)

## What works today

- **Workspace accounts and sessions**: Sign up at `/signup`, sign in at `/login`, and sign out. Passwords use Node `scrypt` with per-user random salts and timing-safe checks; sessions use HMAC-SHA256 signed `HttpOnly` cookies.
- **Inbound webhook ingestion (`/api/ingest/:slug`)**: Captures raw request bytes, strips `Cookie` and `Authorization` headers before storing, checks `Idempotency-Key` / `X-FlowRelay-Idempotency-Key` (including concurrent duplicate race handling), and records `DELIVERED`, `PARTIAL`, `RETRYING`, `FILTERED`, `FAILED`, or `REJECTED` event states.
- **HMAC-SHA256 verification and secret rotation**: Validates `X-FlowRelay-Signature` (`t=...,v1=...`) with `crypto.timingSafeEqual`. Endpoints can enforce signatures (rejecting unsigned or tampered requests with HTTP `401`) and rotate signing secrets with a two-step confirm button.
- **Per-destination filtering and field mapping**: Evaluate nested dot-path rules (`equals`, `not_equals`, `contains`, `exists`), reshape JSON payloads in `MERGE` or `MAPPED_ONLY` mode, and attach custom outbound headers per destination.
- **Atomic SQLite retries and dead-letter replay**: An in-process polling worker started via `src/instrumentation.ts` (plus a standalone `npm run worker` entrypoint) claims pending deliveries atomically in SQLite WAL mode with a 30-second stale-lock timeout and `2s`, `4s`, `8s` exponential backoff. Exhausted deliveries move to `/dead-letters` and can be replayed with `X-FlowRelay-Replay: true` while keeping prior failure attempts intact.
- **Outbound SSRF guard**: Resolves destination hostnames via `dns.lookup` before saving and before every outbound fetch, blocking RFC1918 private LANs, CGNAT, loopback (unless explicitly enabled for local demo receivers), link-local/cloud metadata (`169.254.0.0/16`), non-HTTP schemes, and `3xx` redirects, with a 64 KB response body cap.
- **Multi-page console**: Overview (`/dashboard`), Event Inspector (`/events`), Dead letters (`/dead-letters`), Endpoints (`/endpoints`, `/endpoints/[id]`), and Test sender (`/test-sender`) under a persistent top navigation bar with Cmd/Ctrl+K quick jump.

## What's simulated right now

- **Demo workspace and receivers**: The seeded **Northfield Millwork** workspace routes webhooks to three local routes under `/api/demo/receivers/*` (labelled `Local simulation` in the UI):
  1. `Ledger Webhook Receiver` (`/api/demo/receivers/ledger`): returns `200 OK` immediately.
  2. `Shop Floor Sync` (`/api/demo/receivers/shop-floor`): returns `503 Service Unavailable` on attempt 1, then `200 OK` on automatic retry.
  3. `Legacy ERP Bridge` (`/api/demo/receivers/legacy-erp`): returns `502 Bad Gateway` across automatic retries until parked in Dead letters, then `200 OK` when you click **Replay delivery**.
- **Password resets**: There is no outbound email server wired up for password reset emails.

## Stack

- Next.js 15 (App Router) and TypeScript
- Tailwind CSS v4 and Lenis smooth scroll
- Prisma ORM with SQLite (WAL mode)
- Vitest for unit tests (`15/15` passing across HMAC, filter/map rules, SSRF guard, backoff, and auth)

Read [docs/architecture.md](docs/architecture.md) for the delivery pipeline diagram and internal module breakdown.

## Run it locally

Requires Node 20+.

```bash
git clone https://github.com/bilal335-work/flowrelay.git
cd flowrelay
npm install
npm run setup
npm run dev
```

`npm run setup` copies `.env.example` to `.env` if missing, generates the Prisma client, pushes the SQLite schema to `prisma/dev.db`, and seeds the fictional Northfield Millwork workspace. On hosted standalone Node deployments (such as Hostinger), `src/instrumentation.ts` runs `src/lib/db-init.ts` on server boot to create missing tables in a persistent SQLite path outside the release folder and seed the demo workspace once.

Open `http://localhost:3000`. Click **Continue with Demo Workspace** on `/login`, create a fresh workspace at `/signup`, or sign in directly:

| Role | Email | Password |
| --- | --- | --- |
| Workspace owner (Demo) | `hannah.reid@northfield-demo.example` | `northfield-demo-pass` |

## Tests and checks

```bash
npm test
npm run lint
npm run typecheck
npm run build
```

## Honest limitations

- **Single-node architecture**: SQLite WAL and the in-process polling worker fit local development and single-server small-team deployments, not multi-instance serverless platforms where background timers do not persist across requests. Multi-node deployments would need PostgreSQL and an external queue.
- **No teammate invite flow yet**: Every workspace enforces `OWNER` membership on server routes and `/signup` creates an isolated workspace, but inviting secondary users into an existing workspace is not built yet.
- **DNS TOCTOU window**: Destination hostnames are validated via `dns.lookup` right before `fetch()`, which stops static internal DNS records, though Node's built-in `fetch` does not pin the resolved socket IP directly without a custom HTTP agent.
- **Loopback demo flag**: The built-in simulated receivers require `ALLOW_LOCAL_DESTINATIONS="true"` when targeting loopback. Set `ALLOW_LOCAL_DESTINATIONS="false"` in production if you do not run local demo receivers.

## License

MIT. See [LICENSE](LICENSE).
