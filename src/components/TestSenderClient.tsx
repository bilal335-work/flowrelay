"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { EndpointRecord, EventRecord } from "@/lib/types";
import { StatusBadge } from "./StatusBadge";

const PRESETS = [
  {
    id: "standard-retry",
    label: "Standard Order (Ledger 200 + Shop Floor Sim fails 503 then succeeds 200 on retry)",
    endpointSlug: "order-desk",
    signatureMode: "valid" as const,
    payload: JSON.stringify(
      {
        event: "order.placed",
        priority: "standard",
        order: {
          id: "NF-4102",
          total_cents: 162400,
          items: [{ sku: "DOUGLAS-FIR-2X8", qty: 24 }],
        },
        customer: {
          company: "Elm Street Renovations (Fictional)",
          email: "ap@elmstreet-demo.example",
        },
      },
      null,
      2
    ),
  },
  {
    id: "rush-deadletter",
    label: "Rush Order (Legacy ERP Sim fails 502 until replayed -> Dead Letter)",
    endpointSlug: "order-desk",
    signatureMode: "valid" as const,
    payload: JSON.stringify(
      {
        event: "order.placed",
        priority: "rush",
        order: {
          id: "NF-4103",
          total_cents: 298000,
          items: [{ sku: "CHERRY-VENEER-4X8", qty: 10 }],
        },
        customer: {
          company: "Waverly Cabinetry (Fictional)",
          email: "rush@waverly-demo.example",
        },
      },
      null,
      2
    ),
  },
  {
    id: "filtered-quote",
    label: "Draft Quote (Filtered out by destination rules)",
    endpointSlug: "order-desk",
    signatureMode: "valid" as const,
    payload: JSON.stringify(
      {
        event: "order.draft_saved",
        priority: "standard",
        quote: { id: "QT-988", total_cents: 44100 },
      },
      null,
      2
    ),
  },
  {
    id: "invalid-hmac",
    label: "Tampered HMAC Signature (Rejected 401 and logged to Inspector)",
    endpointSlug: "order-desk",
    signatureMode: "invalid" as const,
    payload: JSON.stringify(
      {
        event: "order.placed",
        priority: "standard",
        order: { id: "NF-BADSIG", total_cents: 5000 },
      },
      null,
      2
    ),
  },
];

export function TestSenderClient({ endpoints }: { endpoints: EndpointRecord[] }) {
  const [endpointId, setEndpointId] = useState<string>(endpoints[0]?.id ?? "");
  const [payload, setPayload] = useState<string>(PRESETS[0].payload);
  const [signatureMode, setSignatureMode] = useState<"valid" | "invalid" | "unsigned">(
    "valid"
  );
  const [idempotencyKey, setIdempotencyKey] = useState<string>("");
  const [lastIdempotencyKey, setLastIdempotencyKey] = useState<string>("");
  const [sending, setSending] = useState(false);
  const [responseInfo, setResponseInfo] = useState<{
    httpStatus: number;
    ingestUrl: string;
    eventId: string | null;
    deduplicated: boolean;
    rejected: boolean;
    message: string;
  } | null>(null);
  const [trackedEvent, setTrackedEvent] = useState<EventRecord | null>(null);

  const pollEvent = useCallback(async (eventId: string) => {
    const res = await fetch(`/api/events/${eventId}`, { cache: "no-store" });
    if (!res.ok) return;
    const data = await res.json();
    setTrackedEvent(data.event);
  }, []);

  useEffect(() => {
    if (!responseInfo?.eventId) return;
    const eventId = responseInfo.eventId;

    const timer = setInterval(() => {
      void pollEvent(eventId);
    }, 1000);
    return () => clearInterval(timer);
  }, [pollEvent, responseInfo?.eventId]);

  function applyPreset(presetId: string) {
    const preset = PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    const matchingEndpoint = endpoints.find((ep) => ep.slug === preset.endpointSlug);
    if (matchingEndpoint) setEndpointId(matchingEndpoint.id);
    setPayload(preset.payload);
    setSignatureMode(preset.signatureMode);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!endpointId) return;
    setSending(true);
    setResponseInfo(null);

    const usedKey = idempotencyKey.trim();

    try {
      const res = await fetch("/api/test-sender", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          endpointId,
          payload,
          signatureMode,
          idempotencyKey: usedKey || undefined,
        }),
      });
      const data = await res.json();
      setResponseInfo({
        httpStatus: data.httpStatus ?? res.status,
        ingestUrl: data.ingestUrl ?? "",
        eventId: data.eventId ?? null,
        deduplicated: Boolean(data.deduplicated),
        rejected: Boolean(data.rejected),
        message: data.message || data.error || "Request finished.",
      });
      if (usedKey) {
        setLastIdempotencyKey(usedKey);
      }
      if (data.eventId) {
        await pollEvent(data.eventId);
      }
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-lg font-semibold tracking-tight text-[#16181d]">
              Built-in Test Sender
            </h1>
            <span className="px-1.5 py-0.5 text-[10px] font-mono bg-[#fffbeb] text-[#92400e] border border-[#fde68a] rounded-[3px]">
              LOCAL SIMULATION
            </span>
          </div>
          <p className="text-xs text-[#535865]">
            Send a real HTTP POST to an inbound endpoint and watch signature verification, retries, and simulated receivers run locally.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-6 bg-[#ffffff] border border-[#dcdcd6] rounded-[4px] p-4 space-y-3.5"
        >
          <div>
            <label className="block text-xs font-medium text-[#16181d] mb-1">
              Scenario Preset
            </label>
            <select
              onChange={(e) => applyPreset(e.target.value)}
              defaultValue="standard-retry"
              className="w-full px-2.5 py-1.5 text-xs bg-[#ffffff] border border-[#dcdcd6] rounded-[3px]"
            >
              {PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#16181d] mb-1">
                Endpoint
              </label>
              <select
                value={endpointId}
                onChange={(e) => setEndpointId(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#ffffff] border border-[#dcdcd6] rounded-[3px]"
              >
                {endpoints.map((ep) => (
                  <option key={ep.id} value={ep.id}>
                    {ep.name} (/{ep.slug})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#16181d] mb-1">
                HMAC Signature Mode
              </label>
              <select
                value={signatureMode}
                onChange={(e) =>
                  setSignatureMode(e.target.value as "valid" | "invalid" | "unsigned")
                }
                className="w-full px-2.5 py-1.5 text-xs bg-[#ffffff] border border-[#dcdcd6] rounded-[3px]"
              >
                <option value="valid">Valid HMAC signature</option>
                <option value="invalid">Invalid signature (test 401)</option>
                <option value="unsigned">Unsigned (no signature header)</option>
              </select>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-medium text-[#16181d]">
                Idempotency-Key header (optional)
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setIdempotencyKey(`sim-${Date.now().toString(36)}`)
                  }
                  className="text-[11px] text-[#0f766e] hover:underline cursor-pointer"
                >
                  Generate key
                </button>
                {lastIdempotencyKey && (
                  <button
                    type="button"
                    onClick={() => setIdempotencyKey(lastIdempotencyKey)}
                    className="text-[11px] text-[#535865] hover:underline cursor-pointer"
                  >
                    Reuse last
                  </button>
                )}
              </div>
            </div>
            <input
              type="text"
              value={idempotencyKey}
              onChange={(e) => setIdempotencyKey(e.target.value)}
              placeholder="e.g. order-nf-4102-v1"
              className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#ffffff] border border-[#dcdcd6] rounded-[3px]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#16181d] mb-1">
              JSON Payload
            </label>
            <textarea
              rows={11}
              value={payload}
              onChange={(e) => setPayload(e.target.value)}
              className="w-full px-2.5 py-2 text-xs font-mono bg-[#f9f9f6] border border-[#dcdcd6] rounded-[3px]"
            />
          </div>

          <button
            type="submit"
            disabled={sending || endpoints.length === 0}
            className="w-full py-2 text-xs font-medium bg-[#0f766e] hover:bg-[#0c625b] text-[#ffffff] rounded-[3px] cursor-pointer disabled:opacity-50"
          >
            {sending ? "Dispatching..." : "Send Test Webhook"}
          </button>
        </form>

        <section className="lg:col-span-6 space-y-4">
          <div className="bg-[#ffffff] border border-[#dcdcd6] rounded-[4px] p-4 space-y-2.5">
            <h2 className="text-xs font-mono font-semibold uppercase text-[#16181d]">
              Ingest Response &amp; Live Delivery Trace
            </h2>

            {!responseInfo ? (
              <p className="text-xs text-[#535865]">
                Fire a test webhook on the left to watch it move through ingest, signature verification, destination filtering, and exponential-backoff retries.
              </p>
            ) : (
              <div className="space-y-3">
                <div className="p-3 bg-[#f9f9f6] border border-[#dcdcd6] rounded-[3px] text-xs space-y-1">
                  <div className="flex items-center justify-between font-mono">
                    <span className="font-semibold text-[#16181d]">
                      HTTP {responseInfo.httpStatus}
                    </span>
                    {responseInfo.deduplicated && <StatusBadge status="DEDUPLICATED" />}
                    {responseInfo.rejected && <StatusBadge status="REJECTED" />}
                  </div>
                  <div className="font-mono text-[11px] text-[#535865] break-all">
                    POST {responseInfo.ingestUrl}
                  </div>
                  <div className="text-[#16181d]">{responseInfo.message}</div>
                  {responseInfo.eventId && (
                    <div className="pt-1">
                      <Link
                        href={`/events?selected=${responseInfo.eventId}`}
                        className="text-xs font-medium text-[#0f766e] hover:underline"
                      >
                        Open full event in Inspector -&gt;
                      </Link>
                    </div>
                  )}
                </div>

                {trackedEvent && (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-mono text-[#707684]">
                        EVENT {trackedEvent.id}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <StatusBadge status={trackedEvent.signatureStatus} />
                        <StatusBadge status={trackedEvent.status} />
                      </div>
                    </div>

                    {trackedEvent.deliveries.length === 0 ? (
                      <div className="p-3 text-xs text-[#535865] bg-[#f9f9f6] border border-[#dcdcd6] rounded-[3px]">
                        No deliveries queued for this event.
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {trackedEvent.deliveries.map((del) => (
                          <div
                            key={del.id}
                            className="border border-[#dcdcd6] rounded-[3px] p-3 space-y-2"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-[#16181d]">
                                {del.destination.name}
                              </span>
                              <StatusBadge status={del.status} />
                            </div>
                            <div className="text-[11px] font-mono text-[#535865]">
                              Attempts: {del.attemptCount}/{del.maxAttempts}
                              {del.lastError ? ` · ${del.lastError}` : ""}
                            </div>

                            {del.attempts.length > 0 && (
                              <div className="space-y-1">
                                {del.attempts.map((att) => (
                                  <div
                                    key={att.id}
                                    className="px-2.5 py-1.5 text-[11px] font-mono bg-[#f9f9f6] border border-[#ecece6] rounded-[2px] flex items-center justify-between gap-2"
                                  >
                                    <span>
                                      Attempt #{att.attemptNumber}: HTTP{" "}
                                      <strong
                                        className={
                                          att.success
                                            ? "text-[#166534]"
                                            : "text-[#991b1b]"
                                        }
                                      >
                                        {att.responseStatus ?? "ERR"}
                                      </strong>
                                    </span>
                                    <span className="text-[#707684]">
                                      {att.durationMs}ms
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
