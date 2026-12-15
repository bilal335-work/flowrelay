import { NextResponse } from "next/server";

/**
 * Local simulated webhook destinations for the built-in demo workspace.
 * Explicitly labelled as local simulations so reviewers can observe retries,
 * dead-letter recovery, and payload transformations without external services.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ name: string }> }
) {
  const { name } = await context.params;
  const attempt = Number(request.headers.get("x-flowrelay-attempt") || "1");
  const isReplay = request.headers.get("x-flowrelay-replay") === "true";
  const deliveryId = request.headers.get("x-flowrelay-delivery-id") || null;
  const eventId = request.headers.get("x-flowrelay-event-id") || null;
  const bodyText = await request.text();

  if (name === "ledger") {
    return NextResponse.json(
      {
        ok: true,
        simulated: true,
        receiver: "ledger",
        eventId,
        deliveryId,
        attempt,
        bytesReceived: Buffer.byteLength(bodyText, "utf8"),
        message: "Accepted by local Ledger Webhook Receiver simulation.",
      },
      { status: 200 }
    );
  }

  if (name === "shop-floor") {
    if (attempt <= 1) {
      return NextResponse.json(
        {
          ok: false,
          simulated: true,
          receiver: "shop-floor",
          eventId,
          deliveryId,
          attempt,
          message:
            "Simulated transient upstream outage (503) on attempt 1. Retry will succeed.",
        },
        { status: 503 }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        simulated: true,
        receiver: "shop-floor",
        eventId,
        deliveryId,
        attempt,
        message: "Accepted on retry by local Shop Floor Sync simulation.",
      },
      { status: 200 }
    );
  }

  if (name === "legacy-erp") {
    if (!isReplay) {
      return NextResponse.json(
        {
          ok: false,
          simulated: true,
          receiver: "legacy-erp",
          eventId,
          deliveryId,
          attempt,
          message:
            "Simulated Legacy ERP gateway error (502); fails automatic attempts until replayed manually.",
        },
        { status: 502 }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        simulated: true,
        receiver: "legacy-erp",
        eventId,
        deliveryId,
        attempt,
        message: "Accepted manual replay by local Legacy ERP Bridge simulation.",
      },
      { status: 200 }
    );
  }

  return NextResponse.json(
    {
      ok: false,
      simulated: true,
      message: `Unknown local simulated receiver "${name}".`,
    },
    { status: 404 }
  );
}
