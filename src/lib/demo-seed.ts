import { hashPassword } from "./auth";
import { signWebhookPayload } from "./hmac";
import { prisma } from "./prisma";

export const DEMO_EMAIL = "hannah.reid@northfield-demo.example";
export const DEMO_PASSWORD = "northfield-demo-pass";
export const DEMO_WORKSPACE_SLUG = "northfield-millwork";
export const DEMO_ORDER_DESK_SECRET = "whsec_northfield_order_desk_demo_secret_89a1";
export const DEMO_YARD_TRACKER_SECRET = "whsec_northfield_yard_tracker_demo_secret_42c7";

export function getLocalAppBaseUrl(): string {
  if (process.env.APP_BASE_URL) {
    return process.env.APP_BASE_URL.replace(/\/+$/, "");
  }
  const port = process.env.PORT || "3000";
  return `http://127.0.0.1:${port}`;
}

export async function ensureDemoWorkspaceSeeded() {
  const existingWorkspace = await prisma.workspace.findUnique({
    where: { slug: DEMO_WORKSPACE_SLUG },
  });

  if (existingWorkspace) {
    if (process.env.APP_BASE_URL) {
      const configuredBase = getLocalAppBaseUrl();
      const simDests = await prisma.destination.findMany({
        where: {
          isSimulated: true,
          endpoint: { workspaceId: existingWorkspace.id },
        },
        select: { id: true, url: true },
      });
      for (const dest of simDests) {
        const idx = dest.url.indexOf("/api/demo/receivers/");
        if (idx !== -1) {
          const desiredUrl = `${configuredBase}${dest.url.slice(idx)}`;
          if (desiredUrl !== dest.url) {
            await prisma.destination.update({
              where: { id: dest.id },
              data: { url: desiredUrl },
            });
          }
        }
      }
    }
    const membership = await prisma.workspaceMember.findFirst({
      where: { workspaceId: existingWorkspace.id, role: "OWNER" },
      include: { user: true },
    });
    if (membership) {
      return { workspace: existingWorkspace, user: membership.user };
    }
  }

  const baseUrl = getLocalAppBaseUrl();
  const now = Date.now();

  const user = await prisma.user.upsert({
    where: { email: DEMO_EMAIL },
    update: {},
    create: {
      email: DEMO_EMAIL,
      name: "Hannah Reid",
      passwordHash: hashPassword(DEMO_PASSWORD),
    },
  });

  const workspace = await prisma.workspace.upsert({
    where: { slug: DEMO_WORKSPACE_SLUG },
    update: { isDemo: true },
    create: {
      name: "Northfield Millwork (Fictional Demo)",
      slug: DEMO_WORKSPACE_SLUG,
      isDemo: true,
    },
  });

  await prisma.workspaceMember.upsert({
    where: {
      workspaceId_userId: {
        workspaceId: workspace.id,
        userId: user.id,
      },
    },
    update: { role: "OWNER" },
    create: {
      workspaceId: workspace.id,
      userId: user.id,
      role: "OWNER",
    },
  });

  // Skip seeding events if endpoints already exist
  const existingEndpoints = await prisma.endpoint.count({
    where: { workspaceId: workspace.id },
  });
  if (existingEndpoints > 0) {
    return { workspace, user };
  }

  const orderEndpoint = await prisma.endpoint.create({
    data: {
      workspaceId: workspace.id,
      name: "Order Desk",
      slug: "order-desk",
      description:
        "Fictional demo endpoint receiving storefront quotes and confirmed lumber orders.",
      signingSecret: DEMO_ORDER_DESK_SECRET,
      requireSignature: false,
      active: true,
    },
  });

  const yardEndpoint = await prisma.endpoint.create({
    data: {
      workspaceId: workspace.id,
      name: "Yard Tracker",
      slug: "yard-tracker",
      description: "Fictional demo endpoint for delivery truck and bay loading updates.",
      signingSecret: DEMO_YARD_TRACKER_SECRET,
      requireSignature: false,
      active: true,
    },
  });

  const ledgerDest = await prisma.destination.create({
    data: {
      endpointId: orderEndpoint.id,
      name: "Ledger Webhook Receiver (Local Simulation)",
      url: `${baseUrl}/api/demo/receivers/ledger`,
      active: true,
      isSimulated: true,
      customHeadersJson: JSON.stringify({ "X-Relay-Target": "northfield-ledger" }),
      filterRulesJson: JSON.stringify([
        { field: "event", operator: "equals", value: "order.placed" },
      ]),
      fieldMapJson: JSON.stringify([
        { sourcePath: "order.id", targetKey: "reference_id" },
        { sourcePath: "order.total_cents", targetKey: "amount_cents" },
      ]),
      mapMode: "MERGE",
      maxAttempts: 4,
      timeoutMs: 5000,
    },
  });

  const shopFloorDest = await prisma.destination.create({
    data: {
      endpointId: orderEndpoint.id,
      name: "Shop Floor Sync (Local Simulation, Flaky)",
      url: `${baseUrl}/api/demo/receivers/shop-floor`,
      active: true,
      isSimulated: true,
      customHeadersJson: JSON.stringify({ "X-Shop-Queue": "cutlist-b" }),
      filterRulesJson: JSON.stringify([
        { field: "event", operator: "not_equals", value: "order.draft_saved" },
      ]),
      fieldMapJson: JSON.stringify([]),
      mapMode: "MERGE",
      maxAttempts: 4,
      timeoutMs: 5000,
    },
  });

  const legacyErpDest = await prisma.destination.create({
    data: {
      endpointId: orderEndpoint.id,
      name: "Legacy ERP Bridge (Local Simulation, Fails Until Replay)",
      url: `${baseUrl}/api/demo/receivers/legacy-erp`,
      active: true,
      isSimulated: true,
      customHeadersJson: JSON.stringify({ "X-ERP-Channel": "rush-priority" }),
      filterRulesJson: JSON.stringify([
        { field: "priority", operator: "equals", value: "rush" },
      ]),
      fieldMapJson: JSON.stringify([
        { sourcePath: "order.id", targetKey: "erp_order_ref" },
        { sourcePath: "customer.company", targetKey: "account_name" },
      ]),
      mapMode: "MAPPED_ONLY",
      maxAttempts: 3,
      timeoutMs: 5000,
    },
  });

  const yardLedgerDest = await prisma.destination.create({
    data: {
      endpointId: yardEndpoint.id,
      name: "Ledger Webhook Receiver (Local Simulation)",
      url: `${baseUrl}/api/demo/receivers/ledger`,
      active: true,
      isSimulated: true,
      customHeadersJson: JSON.stringify({ "X-Relay-Target": "yard-dispatch" }),
      filterRulesJson: JSON.stringify([]),
      fieldMapJson: JSON.stringify([]),
      mapMode: "MERGE",
      maxAttempts: 4,
      timeoutMs: 5000,
    },
  });

  // Seed Event 1: Delivered after 1 retry on Shop Floor Sync
  const payload1 = JSON.stringify({
    event: "order.placed",
    priority: "standard",
    order: {
      id: "NF-4081",
      total_cents: 184500,
      items: [{ sku: "OAK-TREAD-48", qty: 14 }],
    },
    customer: {
      company: "Brampton Builders (Fictional)",
      email: "purchasing@brampton-demo.example",
    },
  });
  const sig1 = signWebhookPayload(
    DEMO_ORDER_DESK_SECRET,
    payload1,
    Math.floor((now - 18 * 60 * 1000) / 1000)
  );
  const event1 = await prisma.webhookEvent.create({
    data: {
      endpointId: orderEndpoint.id,
      idempotencyKey: "seed-nf-4081",
      sourceIp: "127.0.0.1",
      headersJson: JSON.stringify({
        "content-type": "application/json",
        "x-flowrelay-signature": sig1,
        "idempotency-key": "seed-nf-4081",
      }),
      rawBody: payload1,
      contentType: "application/json",
      signatureHeader: sig1,
      signatureStatus: "VALID",
      status: "DELIVERED",
      receivedAt: new Date(now - 18 * 60 * 1000),
    },
  });

  await prisma.delivery.create({
    data: {
      eventId: event1.id,
      destinationId: ledgerDest.id,
      idempotencyKey: `${event1.id}:${ledgerDest.id}`,
      status: "DELIVERED",
      attemptCount: 1,
      maxAttempts: 4,
      lastStatusCode: 200,
      deliveredAt: new Date(now - 18 * 60 * 1000 + 280),
      attempts: {
        create: {
          attemptNumber: 1,
          requestUrl: ledgerDest.url,
          requestHeadersJson: JSON.stringify({
            "content-type": "application/json",
            "x-relay-target": "northfield-ledger",
          }),
          requestBody: JSON.stringify({
            ...JSON.parse(payload1),
            reference_id: "NF-4081",
            amount_cents: 184500,
          }),
          responseStatus: 200,
          responseBodySnippet: JSON.stringify({
            ok: true,
            simulated: true,
            receiver: "ledger",
          }),
          durationMs: 24,
          success: true,
          attemptedAt: new Date(now - 18 * 60 * 1000 + 280),
        },
      },
    },
  });

  await prisma.delivery.create({
    data: {
      eventId: event1.id,
      destinationId: shopFloorDest.id,
      idempotencyKey: `${event1.id}:${shopFloorDest.id}`,
      status: "DELIVERED",
      attemptCount: 2,
      maxAttempts: 4,
      lastStatusCode: 200,
      deliveredAt: new Date(now - 18 * 60 * 1000 + 2400),
      attempts: {
        create: [
          {
            attemptNumber: 1,
            requestUrl: shopFloorDest.url,
            requestHeadersJson: JSON.stringify({
              "content-type": "application/json",
              "x-shop-queue": "cutlist-b",
            }),
            requestBody: payload1,
            responseStatus: 503,
            responseBodySnippet: JSON.stringify({
              ok: false,
              simulated: true,
              message: "Simulated transient outage on attempt 1",
            }),
            durationMs: 18,
            success: false,
            errorMessage: "Destination responded with HTTP 503.",
            attemptedAt: new Date(now - 18 * 60 * 1000 + 220),
          },
          {
            attemptNumber: 2,
            requestUrl: shopFloorDest.url,
            requestHeadersJson: JSON.stringify({
              "content-type": "application/json",
              "x-shop-queue": "cutlist-b",
            }),
            requestBody: payload1,
            responseStatus: 200,
            responseBodySnippet: JSON.stringify({
              ok: true,
              simulated: true,
              receiver: "shop-floor",
            }),
            durationMs: 16,
            success: true,
            attemptedAt: new Date(now - 18 * 60 * 1000 + 2400),
          },
        ],
      },
    },
  });

  // Seed Event 2: Rush order that exhausted retries on Legacy ERP -> Dead Letter
  const payload2 = JSON.stringify({
    event: "order.placed",
    priority: "rush",
    order: {
      id: "NF-4082",
      total_cents: 94200,
      items: [{ sku: "MAPLE-CASING-96", qty: 30 }],
    },
    customer: {
      company: "Cedar Creek Carpentry (Fictional)",
      email: "dispatch@cedarcreek-demo.example",
    },
  });
  const sig2 = signWebhookPayload(
    DEMO_ORDER_DESK_SECRET,
    payload2,
    Math.floor((now - 9 * 60 * 1000) / 1000)
  );
  const event2 = await prisma.webhookEvent.create({
    data: {
      endpointId: orderEndpoint.id,
      idempotencyKey: "seed-nf-4082",
      sourceIp: "127.0.0.1",
      headersJson: JSON.stringify({
        "content-type": "application/json",
        "x-flowrelay-signature": sig2,
        "idempotency-key": "seed-nf-4082",
      }),
      rawBody: payload2,
      contentType: "application/json",
      signatureHeader: sig2,
      signatureStatus: "VALID",
      status: "PARTIAL",
      receivedAt: new Date(now - 9 * 60 * 1000),
    },
  });

  await prisma.delivery.create({
    data: {
      eventId: event2.id,
      destinationId: ledgerDest.id,
      idempotencyKey: `${event2.id}:${ledgerDest.id}`,
      status: "DELIVERED",
      attemptCount: 1,
      maxAttempts: 4,
      lastStatusCode: 200,
      deliveredAt: new Date(now - 9 * 60 * 1000 + 190),
      attempts: {
        create: {
          attemptNumber: 1,
          requestUrl: ledgerDest.url,
          requestHeadersJson: JSON.stringify({
            "content-type": "application/json",
            "x-relay-target": "northfield-ledger",
          }),
          requestBody: JSON.stringify({
            ...JSON.parse(payload2),
            reference_id: "NF-4082",
            amount_cents: 94200,
          }),
          responseStatus: 200,
          responseBodySnippet: JSON.stringify({
            ok: true,
            simulated: true,
            receiver: "ledger",
          }),
          durationMs: 21,
          success: true,
          attemptedAt: new Date(now - 9 * 60 * 1000 + 190),
        },
      },
    },
  });

  const mappedErpBody = JSON.stringify({
    erp_order_ref: "NF-4082",
    account_name: "Cedar Creek Carpentry (Fictional)",
  });

  await prisma.delivery.create({
    data: {
      eventId: event2.id,
      destinationId: legacyErpDest.id,
      idempotencyKey: `${event2.id}:${legacyErpDest.id}`,
      status: "DEAD_LETTER",
      attemptCount: 3,
      maxAttempts: 3,
      lastStatusCode: 502,
      lastError: "Destination responded with HTTP 502.",
      attempts: {
        create: [1, 2, 3].map((attemptNumber) => ({
          attemptNumber,
          requestUrl: legacyErpDest.url,
          requestHeadersJson: JSON.stringify({
            "content-type": "application/json",
            "x-erp-channel": "rush-priority",
          }),
          requestBody: mappedErpBody,
          responseStatus: 502,
          responseBodySnippet: JSON.stringify({
            ok: false,
            simulated: true,
            message: "Simulated Legacy ERP gateway timeout (502); succeeds on manual replay.",
          }),
          durationMs: 32 + attemptNumber * 7,
          success: false,
          errorMessage: "Destination responded with HTTP 502.",
          attemptedAt: new Date(now - 9 * 60 * 1000 + attemptNumber * 2500),
        })),
      },
    },
  });

  // Seed Event 3: Filtered draft event
  const payload3 = JSON.stringify({
    event: "order.draft_saved",
    priority: "standard",
    quote: { id: "QT-912", total_cents: 41200 },
  });
  await prisma.webhookEvent.create({
    data: {
      endpointId: orderEndpoint.id,
      idempotencyKey: "seed-qt-912",
      sourceIp: "127.0.0.1",
      headersJson: JSON.stringify({
        "content-type": "application/json",
        "idempotency-key": "seed-qt-912",
      }),
      rawBody: payload3,
      contentType: "application/json",
      signatureHeader: null,
      signatureStatus: "UNSIGNED",
      status: "FILTERED",
      receivedAt: new Date(now - 5 * 60 * 1000),
    },
  });

  // Seed Event 4: Yard Tracker dispatch event
  const payload4 = JSON.stringify({
    event: "dispatch.departed",
    truck: "TRUCK-04",
    route: "East Bay Loop",
    stops: 6,
  });
  const sig4 = signWebhookPayload(
    DEMO_YARD_TRACKER_SECRET,
    payload4,
    Math.floor((now - 3 * 60 * 1000) / 1000)
  );
  const event4 = await prisma.webhookEvent.create({
    data: {
      endpointId: yardEndpoint.id,
      idempotencyKey: "seed-yard-04",
      sourceIp: "127.0.0.1",
      headersJson: JSON.stringify({
        "content-type": "application/json",
        "x-flowrelay-signature": sig4,
        "idempotency-key": "seed-yard-04",
      }),
      rawBody: payload4,
      contentType: "application/json",
      signatureHeader: sig4,
      signatureStatus: "VALID",
      status: "DELIVERED",
      receivedAt: new Date(now - 3 * 60 * 1000),
    },
  });

  await prisma.delivery.create({
    data: {
      eventId: event4.id,
      destinationId: yardLedgerDest.id,
      idempotencyKey: `${event4.id}:${yardLedgerDest.id}`,
      status: "DELIVERED",
      attemptCount: 1,
      maxAttempts: 4,
      lastStatusCode: 200,
      deliveredAt: new Date(now - 3 * 60 * 1000 + 140),
      attempts: {
        create: {
          attemptNumber: 1,
          requestUrl: yardLedgerDest.url,
          requestHeadersJson: JSON.stringify({
            "content-type": "application/json",
            "x-relay-target": "yard-dispatch",
          }),
          requestBody: payload4,
          responseStatus: 200,
          responseBodySnippet: JSON.stringify({
            ok: true,
            simulated: true,
            receiver: "ledger",
          }),
          durationMs: 14,
          success: true,
          attemptedAt: new Date(now - 3 * 60 * 1000 + 140),
        },
      },
    },
  });

  return { workspace, user };
}
