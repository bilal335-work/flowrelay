<img src="docs/logo.svg" alt="FlowRelay logo" width="56" />

# FlowRelay

FlowRelay is a self-hosted webhook and API automation console for small teams. Upstream tools send webhooks to FlowRelay, which verifies HMAC-SHA256 signatures, stores raw requests in SQLite, evaluates destination filtering and field-mapping rules, and delivers payloads with exponential backoff, idempotency keys, dead-letter handling, and SSRF protection.

## Screenshots

### Operations Console Dashboard
![FlowRelay Dashboard](docs/screenshots/dashboard.png)

### Event Inspector
![FlowRelay Event Inspector](docs/screenshots/event-inspector.png)

### Dead Letter Queue
![FlowRelay Dead Letters](docs/screenshots/dead-letters.png)

### Endpoint Settings & Routing Rules
![FlowRelay Endpoint Settings](docs/screenshots/endpoint-settings.png)

## Quick Start

```bash
npm install
npm run setup
npm run dev
```

Or run the production build locally:

```bash
npm run build
npm run start
```

Open `http://localhost:3000`.

## Demo Login (Fictional Workspace)

The seed script creates a fictional cabinetry and timber shop workspace called **Northfield Millwork (Fictional Demo)** so you can explore the console without configuring external services or API keys.

- Click **One-Click Demo Login** on the sign-in page, or sign in manually with:
  - Email: `hannah.reid@northfield-demo.example`
  - Password: `northfield-demo-pass`
  - Role: `OWNER`

### Local Simulated Receivers

The demo workspace includes three built-in simulated receivers under `/api/demo/receivers/*` (labelled `LOCAL SIM` in the UI):

1. `Ledger Webhook Receiver` (`/api/demo/receivers/ledger`): returns `200 OK` immediately.
2. `Shop Floor Sync` (`/api/demo/receivers/shop-floor`): returns `503 Service Unavailable` on attempt 1, then succeeds with `200 OK` on retry.
3. `Legacy ERP Bridge` (`/api/demo/receivers/legacy-erp`): returns `502 Bad Gateway` on automatic attempts until exhausted into Dead Letters, then succeeds with `200 OK` when you click **Replay Delivery**.

Use the built-in **Test Sender** (`/test-sender` or the Quick Test Sender panel on the dashboard) to fire sample payloads and watch retries and dead-letter recovery live.

## Architecture Summary

- **Framework**: Next.js App Router + TypeScript + Tailwind CSS
- **Database**: Prisma ORM + SQLite (with WAL mode enabled)
- **Auth**: Per-user `scrypt` password hashes, workspace memberships with `OWNER` role, and HMAC-signed `HttpOnly` session cookies
- **Delivery Engine**: In-process polling worker started via Next.js `instrumentation.ts` (plus a standalone `npm run worker` entrypoint) with atomic row locking, exponential backoff (`2s`, `4s`, `8s`, ...), idempotency keys, and Dead Letter Queue
- **Security**: SSRF guard on destination URLs (`src/lib/ssrf.ts`), outbound request timeouts, 64 KB response body cap, and manual redirect blocking

Read [docs/architecture.md](docs/architecture.md) for the full pipeline diagram and technical notes.

## Scripts

- `npm run dev` - Start Next.js development server
- `npm run build` - Generate Prisma client and build Next.js production bundle
- `npm run start` - Start Next.js production server (includes in-process delivery worker)
- `npm run worker` - Run the standalone delivery worker process
- `npm test` - Run Vitest unit tests (SSRF guard, HMAC verification, rules, auth, backoff)
- `npm run typecheck` - Run TypeScript type checking (`tsc --noEmit`)
- `npm run lint` - Run ESLint
- `npm run db:push` - Push Prisma schema to SQLite
- `npm run db:seed` - Seed the fictional demo workspace

## Honest Limitations

- **Single-node worker model**: The default in-process polling worker and SQLite database work reliably for local setups and single-server small-team deployments, but they aren't designed for multi-instance serverless platforms (like Vercel functions) where background timers don't persist between requests. Multi-node deployments would need PostgreSQL and an external job queue.
- **No multi-user invite UI yet**: Workspaces enforce `OWNER` membership on every route and account creation creates a separate workspace, but inviting secondary teammates into an existing workspace isn't implemented yet.
- **DNS TOCTOU window**: Destination hostnames are resolved and checked via `dns.lookup` immediately before `fetch()`, which catches static internal DNS records, though Node's built-in `fetch` doesn't pin the resolved socket IP directly without a custom HTTP agent.
- **Local demo receivers**: The built-in `Order Desk` and `Yard Tracker` destinations point to local `/api/demo/receivers/*` simulator routes, which require `ALLOW_LOCAL_DESTINATIONS="true"` in `.env`. Turn `ALLOW_LOCAL_DESTINATIONS="false"` in production so loopback addresses are blocked.

## License

MIT - see [LICENSE](LICENSE).
