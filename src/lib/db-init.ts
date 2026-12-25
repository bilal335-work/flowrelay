import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { ensureDemoWorkspaceSeeded } from "./demo-seed";
import { ensureSqlitePragmas, prisma } from "./prisma";

// Hostinger's Next.js preset runs the standalone server directly and never
// calls `npm run start`, so database setup cannot live only in a start script.
// This runs once at server startup (see src/instrumentation.ts): it creates the
// SQLite directory and any missing tables/indexes, enables WAL mode, and seeds
// the fictional Northfield Millwork demo workspace once.

const CREATE_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS "User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "User_email_key" ON "User"("email")`,

  `CREATE TABLE IF NOT EXISTS "Workspace" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "isDemo" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "Workspace_slug_key" ON "Workspace"("slug")`,

  `CREATE TABLE IF NOT EXISTS "WorkspaceMember" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "workspaceId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'OWNER',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "WorkspaceMember_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "WorkspaceMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "WorkspaceMember_workspaceId_userId_key" ON "WorkspaceMember"("workspaceId", "userId")`,

  `CREATE TABLE IF NOT EXISTS "Endpoint" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "workspaceId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "signingSecret" TEXT NOT NULL,
    "requireSignature" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Endpoint_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace" ("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "Endpoint_slug_key" ON "Endpoint"("slug")`,

  `CREATE TABLE IF NOT EXISTS "Destination" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "endpointId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "isSimulated" BOOLEAN NOT NULL DEFAULT false,
    "customHeadersJson" TEXT NOT NULL DEFAULT '{}',
    "filterRulesJson" TEXT NOT NULL DEFAULT '[]',
    "fieldMapJson" TEXT NOT NULL DEFAULT '[]',
    "mapMode" TEXT NOT NULL DEFAULT 'MERGE',
    "maxAttempts" INTEGER NOT NULL DEFAULT 4,
    "timeoutMs" INTEGER NOT NULL DEFAULT 5000,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Destination_endpointId_fkey" FOREIGN KEY ("endpointId") REFERENCES "Endpoint" ("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`,

  `CREATE TABLE IF NOT EXISTS "WebhookEvent" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "endpointId" TEXT NOT NULL,
    "idempotencyKey" TEXT,
    "sourceIp" TEXT,
    "headersJson" TEXT NOT NULL,
    "rawBody" TEXT NOT NULL,
    "contentType" TEXT,
    "signatureHeader" TEXT,
    "signatureStatus" TEXT NOT NULL DEFAULT 'UNSIGNED',
    "status" TEXT NOT NULL DEFAULT 'QUEUED',
    "receivedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "WebhookEvent_endpointId_fkey" FOREIGN KEY ("endpointId") REFERENCES "Endpoint" ("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "WebhookEvent_endpointId_idempotencyKey_key" ON "WebhookEvent"("endpointId", "idempotencyKey")`,
  `CREATE INDEX IF NOT EXISTS "WebhookEvent_endpointId_receivedAt_idx" ON "WebhookEvent"("endpointId", "receivedAt")`,
  `CREATE INDEX IF NOT EXISTS "WebhookEvent_status_receivedAt_idx" ON "WebhookEvent"("status", "receivedAt")`,

  `CREATE TABLE IF NOT EXISTS "Delivery" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "eventId" TEXT NOT NULL,
    "destinationId" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "attemptCount" INTEGER NOT NULL DEFAULT 0,
    "maxAttempts" INTEGER NOT NULL DEFAULT 4,
    "nextAttemptAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lockedAt" DATETIME,
    "lastError" TEXT,
    "lastStatusCode" INTEGER,
    "deliveredAt" DATETIME,
    "replayCount" INTEGER NOT NULL DEFAULT 0,
    "replayPending" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Delivery_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "WebhookEvent" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Delivery_destinationId_fkey" FOREIGN KEY ("destinationId") REFERENCES "Destination" ("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "Delivery_idempotencyKey_key" ON "Delivery"("idempotencyKey")`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "Delivery_eventId_destinationId_key" ON "Delivery"("eventId", "destinationId")`,
  `CREATE INDEX IF NOT EXISTS "Delivery_status_nextAttemptAt_idx" ON "Delivery"("status", "nextAttemptAt")`,

  `CREATE TABLE IF NOT EXISTS "DeliveryAttempt" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "deliveryId" TEXT NOT NULL,
    "attemptNumber" INTEGER NOT NULL,
    "isReplay" BOOLEAN NOT NULL DEFAULT false,
    "requestUrl" TEXT NOT NULL,
    "requestHeadersJson" TEXT NOT NULL,
    "requestBody" TEXT NOT NULL,
    "responseStatus" INTEGER,
    "responseBodySnippet" TEXT,
    "durationMs" INTEGER NOT NULL,
    "success" BOOLEAN NOT NULL,
    "errorMessage" TEXT,
    "attemptedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DeliveryAttempt_deliveryId_fkey" FOREIGN KEY ("deliveryId") REFERENCES "Delivery" ("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS "DeliveryAttempt_deliveryId_attemptNumber_idx" ON "DeliveryAttempt"("deliveryId", "attemptNumber")`,
];

let initPromise: Promise<void> | null = null;

export function initDatabase(): Promise<void> {
  initPromise ??= (async () => {
    const url = process.env.DATABASE_URL ?? "";
    if (url.startsWith("file:/")) {
      try {
        mkdirSync(dirname(url.slice("file:".length)), { recursive: true });
      } catch {
        // Prisma will surface a clear error if the directory cannot be created.
      }
    }

    await ensureSqlitePragmas();

    for (const statement of CREATE_STATEMENTS) {
      await prisma.$executeRawUnsafe(statement);
    }

    await ensureDemoWorkspaceSeeded();
  })();

  return initPromise;
}
