# FlowRelay Architecture

FlowRelay is a self-hosted webhook ingestion, transformation, and delivery console built for small teams on a single-node Next.js + SQLite stack.

## System Overview

```text
Upstream Sender
   |
   | POST /api/ingest/:slug
   v
[1] Ingest Handler (src/app/api/ingest/[slug]/route.ts)
   |-- Reads raw request body + headers
   |-- Checks Idempotency-Key uniqueness per endpoint
   |-- Verifies HMAC-SHA256 signature (VALID / INVALID / UNSIGNED)
   |-- Evaluates destination filter rules (src/lib/rules.ts)
   |-- Persists WebhookEvent + Delivery rows in SQLite
   '-- Kicks in-process worker tick
   |
   v
[2] Delivery Worker (src/lib/delivery-engine.ts + src/lib/worker-loop.ts)
   |-- Polls due PENDING / RETRYING deliveries (and recovers stale locks)
   |-- Claims rows atomically via status + lockedAt conditional update
   |-- Applies field mappings (MERGE or MAPPED_ONLY) + custom headers
   |-- Signs outbound payload with X-FlowRelay-Signature
   |-- Runs SSRF guard (DNS + IP range check) and safeOutboundPost()
   '-- Logs DeliveryAttempt with status, latency, and capped body snippet
   |
   +--> HTTP 2xx: marks Delivery DELIVERED and updates WebhookEvent status
   +--> Error / non-2xx: schedules exponential backoff retry (2s, 4s, 8s...)
   '--> Exhausted maxAttempts: moves Delivery to DEAD_LETTER for manual replay
```

## Key Design Decisions

### 1. Background Worker Strategy (Local & Small-Team)

FlowRelay uses a dual-compatible worker design backed by SQLite:

- **In-process worker (`src/instrumentation.ts` -> `src/lib/worker-loop.ts`)**: When the Next.js Node.js server boots (`next dev` or `next start`), `register()` starts a 1.5s polling loop with an in-process concurrency guard. Ingest and replay handlers also call `triggerWorkerTick()` so new work starts immediately instead of waiting for the next poll interval.
- **Standalone worker (`npm run worker` -> `src/worker.ts`)**: Runs the exact same `processDueDeliveries()` function in a dedicated Node process. Both processes share SQLite WAL mode (`PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;`) and use an optimistic atomic claim (`updateMany` matching `status` and `lockedAt`) so two ticks don't double-deliver the same row.

Why this approach: For a single-server local or small-team deployment, SQLite + an in-process timer means zero extra moving parts (no Redis, RabbitMQ, or Docker required). The trade-off is that this doesn't scale across multiple horizontal web containers or serverless functions, which would need a dedicated queue (such as Redis/BullMQ or SQS) and PostgreSQL.

### 2. Idempotency & Replay

- **Inbound deduplication**: If a sender passes `Idempotency-Key` or `X-FlowRelay-Idempotency-Key`, SQLite enforces `@@unique([endpointId, idempotencyKey])` on `WebhookEvent`. Repeating the same key returns HTTP `200` without queuing duplicate deliveries.
- **Outbound idempotency**: Each `Delivery` row is unique on `(eventId, destinationId)` and carries a deterministic `idempotencyKey` sent in `X-FlowRelay-Idempotency-Key`. Non-replay dispatches check `deliveredAt === null` before sending.
- **Manual replay**: Replaying a delivery from the Inspector or Dead Letters resets `status = "PENDING"`, sets `replayPending = true`, increments `replayCount`, and expands `maxAttempts` if exhausted. Every previous `DeliveryAttempt` row stays intact for auditability.

### 3. SSRF & Outbound Request Safety (`src/lib/ssrf.ts`)

Destination URLs are validated twice: when saved in Endpoint Settings and again immediately before every outbound `fetch()` call.

- Only `http:` and `https:` protocols are accepted; embedded credentials (`user:pass@host`) are rejected.
- Hostnames are resolved via `dns.lookup(..., { all: true })` and every returned IP (including IPv4-mapped IPv6 addresses like `::ffff:127.0.0.1`) is checked against blocked ranges.
- Private RFC1918 networks (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`), CGNAT (`100.64.0.0/10`), link-local / cloud metadata (`169.254.0.0/16`, `fe80::/10`), unspecified (`0.0.0.0/8`, `::`), and IPv6 ULA (`fc00::/7`) are always blocked.
- Loopback (`127.0.0.0/8`, `::1`, `localhost`) is blocked by default and permitted only when `ALLOW_LOCAL_DESTINATIONS="true"` is explicitly set for local development and built-in simulated receivers.
- Outbound `fetch()` uses `redirect: "manual"` (3xx redirects fail instead of following to internal targets), `AbortSignal.timeout(timeoutMs)` (capped at 15s), and `readCappedResponseBody()` (stops reading after 64 KB).
