import { signWebhookPayload, verifyWebhookSignature } from "./hmac";
import { ensureSqlitePragmas, prisma } from "./prisma";
import {
  applyFieldMappings,
  evaluateFilterRules,
  MapMode,
  parseCustomHeaders,
  parseFieldMappings,
  parseFilterRules,
  parseJsonSafe,
} from "./rules";
import { DnsLookupFn, safeOutboundPost } from "./ssrf";

const LOCK_TTL_MS = 30_000;
const BASE_BACKOFF_MS = 2_000;
const MAX_BACKOFF_MS = 60_000;

export function computeBackoffMs(
  attemptNumber: number,
  baseDelayMs: number = BASE_BACKOFF_MS
): number {
  const exponent = Math.max(0, attemptNumber - 1);
  return Math.min(baseDelayMs * Math.pow(2, exponent), MAX_BACKOFF_MS);
}

const HOP_BY_HOP_HEADERS = new Set([
  "host",
  "content-length",
  "connection",
  "keep-alive",
  "transfer-encoding",
  "upgrade",
]);

function sanitizeCustomHeaders(custom: Record<string, string>): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(custom)) {
    if (HOP_BY_HOP_HEADERS.has(key.toLowerCase())) continue;
    result[key] = value;
  }
  return result;
}

export async function recomputeEventStatus(eventId: string): Promise<string> {
  const event = await prisma.webhookEvent.findUnique({
    where: { id: eventId },
    select: {
      id: true,
      signatureStatus: true,
      status: true,
      deliveries: { select: { status: true } },
    },
  });

  if (!event) return "QUEUED";

  if (event.status === "REJECTED" || event.signatureStatus === "INVALID") {
    return "REJECTED";
  }

  const statuses = event.deliveries.map((d) => d.status);
  let nextStatus = "FILTERED";

  if (statuses.length > 0) {
    const hasPending = statuses.some(
      (s) => s === "PENDING" || s === "PROCESSING" || s === "RETRYING"
    );
    const hasRetrying = statuses.some((s) => s === "RETRYING");
    const allDelivered = statuses.every((s) => s === "DELIVERED");
    const allDead = statuses.every((s) => s === "DEAD_LETTER");
    const hasDelivered = statuses.some((s) => s === "DELIVERED");
    const hasDead = statuses.some((s) => s === "DEAD_LETTER");

    if (hasPending) {
      nextStatus = hasRetrying || hasDead ? "RETRYING" : "QUEUED";
    } else if (allDelivered) {
      nextStatus = "DELIVERED";
    } else if (allDead) {
      nextStatus = "FAILED";
    } else if (hasDelivered && hasDead) {
      nextStatus = "PARTIAL";
    }
  }

  if (nextStatus !== event.status) {
    await prisma.webhookEvent.update({
      where: { id: eventId },
      data: { status: nextStatus },
    });
  }

  return nextStatus;
}

export interface IngestResult {
  httpStatus: number;
  deduplicated: boolean;
  rejected: boolean;
  eventId?: string;
  signatureStatus?: string;
  queuedDeliveries?: number;
  message: string;
}

export async function ingestWebhook(params: {
  slug: string;
  rawBody: string;
  headers: Record<string, string>;
  sourceIp?: string | null;
}): Promise<IngestResult> {
  await ensureSqlitePragmas();

  const endpoint = await prisma.endpoint.findUnique({
    where: { slug: params.slug },
    include: {
      destinations: {
        where: { active: true },
        orderBy: { createdAt: "asc" },
      },
    },
  });

  if (!endpoint) {
    return {
      httpStatus: 404,
      deduplicated: false,
      rejected: false,
      message: "Endpoint not found.",
    };
  }

  if (!endpoint.active) {
    return {
      httpStatus: 403,
      deduplicated: false,
      rejected: true,
      message: "Endpoint is paused.",
    };
  }

  const normalizedHeaders: Record<string, string> = {};
  for (const [k, v] of Object.entries(params.headers)) {
    normalizedHeaders[k.toLowerCase()] = v;
  }

  const rawIdempotency =
    normalizedHeaders["idempotency-key"] ||
    normalizedHeaders["x-flowrelay-idempotency-key"] ||
    null;
  const idempotencyKey = rawIdempotency ? rawIdempotency.trim().slice(0, 128) : null;

  if (idempotencyKey) {
    const existing = await prisma.webhookEvent.findUnique({
      where: {
        endpointId_idempotencyKey: {
          endpointId: endpoint.id,
          idempotencyKey,
        },
      },
      select: { id: true, signatureStatus: true },
    });

    if (existing) {
      return {
        httpStatus: 200,
        deduplicated: true,
        rejected: false,
        eventId: existing.id,
        signatureStatus: existing.signatureStatus,
        queuedDeliveries: 0,
        message: "Duplicate idempotency key; existing event preserved.",
      };
    }
  }

  const signatureHeader =
    normalizedHeaders["x-flowrelay-signature"] ||
    normalizedHeaders["x-hub-signature-256"] ||
    null;

  const signatureStatus = verifyWebhookSignature(
    endpoint.signingSecret,
    params.rawBody,
    signatureHeader
  );

  const shouldReject =
    signatureStatus === "INVALID" ||
    (endpoint.requireSignature && signatureStatus !== "VALID");

  const storedHeaders = { ...normalizedHeaders };
  delete storedHeaders["cookie"];
  delete storedHeaders["authorization"];

  if (shouldReject) {
    const rejectedEvent = await prisma.webhookEvent.create({
      data: {
        endpointId: endpoint.id,
        idempotencyKey,
        sourceIp: params.sourceIp ?? null,
        headersJson: JSON.stringify(storedHeaders),
        rawBody: params.rawBody,
        contentType: normalizedHeaders["content-type"] ?? null,
        signatureHeader,
        signatureStatus,
        status: "REJECTED",
      },
    });

    return {
      httpStatus: 401,
      deduplicated: false,
      rejected: true,
      eventId: rejectedEvent.id,
      signatureStatus,
      queuedDeliveries: 0,
      message:
        signatureStatus === "INVALID"
          ? "Invalid HMAC signature."
          : "Endpoint requires a valid HMAC signature.",
    };
  }

  const parsedPayload = parseJsonSafe<unknown>(params.rawBody, null);
  const matchingDestinations = endpoint.destinations.filter((dest) => {
    const rules = parseFilterRules(dest.filterRulesJson);
    if (rules.length === 0) return true;
    return evaluateFilterRules(parsedPayload, rules);
  });

  let event;
  try {
    event = await prisma.webhookEvent.create({
      data: {
        endpointId: endpoint.id,
        idempotencyKey,
        sourceIp: params.sourceIp ?? null,
        headersJson: JSON.stringify(storedHeaders),
        rawBody: params.rawBody,
        contentType: normalizedHeaders["content-type"] ?? null,
        signatureHeader,
        signatureStatus,
        status: matchingDestinations.length > 0 ? "QUEUED" : "FILTERED",
      },
    });
  } catch (err) {
    // Handle concurrent duplicate idempotency-key race cleanly
    if (
      idempotencyKey &&
      typeof err === "object" &&
      err !== null &&
      "code" in err &&
      (err as { code?: string }).code === "P2002"
    ) {
      const existing = await prisma.webhookEvent.findUnique({
        where: {
          endpointId_idempotencyKey: {
            endpointId: endpoint.id,
            idempotencyKey,
          },
        },
        select: { id: true, signatureStatus: true },
      });
      if (existing) {
        return {
          httpStatus: 200,
          deduplicated: true,
          rejected: false,
          eventId: existing.id,
          signatureStatus: existing.signatureStatus,
          queuedDeliveries: 0,
          message: "Duplicate idempotency key; existing event preserved.",
        };
      }
    }
    throw err;
  }

  if (matchingDestinations.length > 0) {
    for (const dest of matchingDestinations) {
      await prisma.delivery.create({
        data: {
          eventId: event.id,
          destinationId: dest.id,
          idempotencyKey: idempotencyKey
            ? `${endpoint.id}:${idempotencyKey}:${dest.id}`
            : `${event.id}:${dest.id}`,
          status: "PENDING",
          attemptCount: 0,
          maxAttempts: dest.maxAttempts,
          nextAttemptAt: new Date(),
        },
      });
    }
  }

  return {
    httpStatus: 202,
    deduplicated: false,
    rejected: false,
    eventId: event.id,
    signatureStatus,
    queuedDeliveries: matchingDestinations.length,
    message:
      matchingDestinations.length > 0
        ? `Accepted and queued ${matchingDestinations.length} delivery job(s).`
        : "Accepted, but no active destinations matched the filter rules.",
  };
}

export interface ProcessDeliveryOptions {
  batchSize?: number;
  fetchImpl?: typeof fetch;
  lookupFn?: DnsLookupFn;
  allowLocal?: boolean;
  baseDelayMs?: number;
}

async function executeClaimedDelivery(
  deliveryId: string,
  options?: ProcessDeliveryOptions
): Promise<boolean> {
  const delivery = await prisma.delivery.findUnique({
    where: { id: deliveryId },
    include: {
      event: {
        include: {
          endpoint: true,
        },
      },
      destination: true,
    },
  });

  if (!delivery) return false;

  // Idempotency guard: never send a non-replay delivery that was already delivered.
  if (delivery.deliveredAt !== null && !delivery.replayPending) {
    await prisma.delivery.update({
      where: { id: delivery.id },
      data: { status: "DELIVERED", lockedAt: null },
    });
    await recomputeEventStatus(delivery.eventId);
    return false;
  }

  const attemptNumber = delivery.attemptCount + 1;
  const isReplay = delivery.replayPending;
  const parsedPayload = parseJsonSafe<unknown>(delivery.event.rawBody, null);
  const mappings = parseFieldMappings(delivery.destination.fieldMapJson);
  const mapMode: MapMode =
    delivery.destination.mapMode === "MAPPED_ONLY" ? "MAPPED_ONLY" : "MERGE";

  const requestBody = applyFieldMappings(
    delivery.event.rawBody,
    parsedPayload,
    mappings,
    mapMode
  );

  const customHeaders = sanitizeCustomHeaders(
    parseCustomHeaders(delivery.destination.customHeadersJson)
  );
  const outboundSignature = signWebhookPayload(
    delivery.event.endpoint.signingSecret,
    requestBody
  );

  const requestHeaders: Record<string, string> = {
    "Content-Type":
      mappings.length > 0
        ? "application/json"
        : delivery.event.contentType || "application/json",
    ...customHeaders,
    "User-Agent": "FlowRelay-Dispatcher/0.1",
    "X-FlowRelay-Event-Id": delivery.eventId,
    "X-FlowRelay-Delivery-Id": delivery.id,
    "X-FlowRelay-Idempotency-Key": delivery.idempotencyKey,
    "X-FlowRelay-Attempt": String(attemptNumber),
    "X-FlowRelay-Replay": isReplay ? "true" : "false",
    "X-FlowRelay-Signature": outboundSignature,
  };

  const result = await safeOutboundPost({
    url: delivery.destination.url,
    headers: requestHeaders,
    body: requestBody,
    timeoutMs: delivery.destination.timeoutMs,
    allowLocal: options?.allowLocal,
    lookupFn: options?.lookupFn,
    fetchImpl: options?.fetchImpl,
  });

  await prisma.deliveryAttempt.create({
    data: {
      deliveryId: delivery.id,
      attemptNumber,
      isReplay,
      requestUrl: delivery.destination.url,
      requestHeadersJson: JSON.stringify(requestHeaders),
      requestBody,
      responseStatus: result.statusCode,
      responseBodySnippet: result.responseSnippet,
      durationMs: result.durationMs,
      success: result.ok,
      errorMessage: result.errorMessage,
    },
  });

  if (result.ok) {
    await prisma.delivery.update({
      where: { id: delivery.id },
      data: {
        status: "DELIVERED",
        attemptCount: attemptNumber,
        lockedAt: null,
        replayPending: false,
        lastError: null,
        lastStatusCode: result.statusCode,
        deliveredAt: new Date(),
      },
    });
  } else {
    const exhausted = attemptNumber >= delivery.maxAttempts;
    const backoffMs = computeBackoffMs(attemptNumber, options?.baseDelayMs);
    await prisma.delivery.update({
      where: { id: delivery.id },
      data: {
        status: exhausted ? "DEAD_LETTER" : "RETRYING",
        attemptCount: attemptNumber,
        lockedAt: null,
        replayPending: false,
        lastError: result.errorMessage,
        lastStatusCode: result.statusCode,
        nextAttemptAt: new Date(Date.now() + backoffMs),
      },
    });
  }

  await recomputeEventStatus(delivery.eventId);
  return true;
}

export async function processDueDeliveries(
  options?: ProcessDeliveryOptions
): Promise<number> {
  await ensureSqlitePragmas();
  const now = new Date();
  const staleThreshold = new Date(now.getTime() - LOCK_TTL_MS);
  const batchSize = options?.batchSize ?? 10;

  const candidates = await prisma.delivery.findMany({
    where: {
      OR: [
        {
          status: { in: ["PENDING", "RETRYING"] },
          nextAttemptAt: { lte: now },
        },
        {
          status: "PROCESSING",
          lockedAt: { lt: staleThreshold },
        },
      ],
    },
    orderBy: { nextAttemptAt: "asc" },
    take: batchSize,
    select: { id: true, status: true },
  });

  let processed = 0;
  for (const candidate of candidates) {
    const claim = await prisma.delivery.updateMany({
      where: {
        id: candidate.id,
        status: candidate.status,
        OR: [{ lockedAt: null }, { lockedAt: { lt: staleThreshold } }],
      },
      data: {
        status: "PROCESSING",
        lockedAt: new Date(),
      },
    });

    if (claim.count === 0) continue;
    const didRun = await executeClaimedDelivery(candidate.id, options);
    if (didRun) processed += 1;
  }

  return processed;
}

export async function replayDelivery(
  deliveryId: string,
  workspaceId: string,
  options?: ProcessDeliveryOptions
): Promise<{ ok: boolean; message: string; status?: string }> {
  await ensureSqlitePragmas();

  const delivery = await prisma.delivery.findFirst({
    where: {
      id: deliveryId,
      event: {
        endpoint: {
          workspaceId,
        },
      },
    },
    include: {
      destination: true,
    },
  });

  if (!delivery) {
    return { ok: false, message: "Delivery not found in this workspace." };
  }

  if (delivery.status === "PROCESSING") {
    return { ok: false, message: "Delivery is currently in flight." };
  }

  const nextMaxAttempts = Math.max(delivery.maxAttempts, delivery.attemptCount + 2);

  await prisma.delivery.update({
    where: { id: delivery.id },
    data: {
      status: "PENDING",
      replayPending: true,
      replayCount: { increment: 1 },
      maxAttempts: nextMaxAttempts,
      nextAttemptAt: new Date(),
      lockedAt: null,
    },
  });

  await recomputeEventStatus(delivery.eventId);

  // Claim and dispatch immediately so the operator gets instant feedback on replay.
  const claim = await prisma.delivery.updateMany({
    where: {
      id: delivery.id,
      status: "PENDING",
      lockedAt: null,
    },
    data: {
      status: "PROCESSING",
      lockedAt: new Date(),
    },
  });

  if (claim.count > 0) {
    await executeClaimedDelivery(delivery.id, options);
  }

  const updated = await prisma.delivery.findUnique({
    where: { id: delivery.id },
    select: { status: true },
  });

  return {
    ok: true,
    status: updated?.status ?? "PENDING",
    message:
      updated?.status === "DELIVERED"
        ? "Replay succeeded."
        : "Replay attempted and scheduled according to retry policy.",
  };
}
