"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { EndpointRecord, EventRecord } from "@/lib/types";
import { ProgressButton } from "./controls/ProgressButton";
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
  const [payloadError, setPayloadError] = useState<string | null>(null);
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
    setPayloadError(null);
    setSignatureMode(preset.signatureMode);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!endpointId) return;

    try {
      JSON.parse(payload);
    } catch {
      setPayloadError(
        "Payload is not valid JSON. Check commas, brackets, and double quotes, then try again."
      );
      return;
    }

    setPayloadError(null);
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
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-lg font-semibold tracking-tight text-[var(--text-primary)]">
              Built-in Test Sender
            </h1>
            <span className="px-1.5 py-0.5 text-[10px] font-mono bg-[var(--status-retrying-bg)] text-[var(--status-retrying)] border border-[var(--status-retrying-border)] rounded-[var(--radius-chip)]">
              LOCAL SIMULATION
            </span>
          </div>
          <p className="text-xs text-[var(--text-secondary)] max-w-[65ch]">
            Send a real HTTP POST to an inbound endpoint and watch signature verification, retries, and simulated receivers run locally.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-6 bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[var(--radius-panel)] p-4 space-y-3.5"
        >
          <div>
            <label htmlFor="test-sender-preset" className="block text-xs font-medium text-[var(--text-primary)] mb-1">
              Scenario Preset
            </label>
            <select
              id="test-sender-preset"
              onChange={(e) => applyPreset(e.target.value)}
              defaultValue="standard-retry"
              className="w-full px-2.5 py-1.5 text-xs bg-[var(--bg-inset)] text-[var(--text-primary)] border border-[var(--border-hairline)] rounded-[var(--radius-control)]"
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
              <label htmlFor="test-sender-endpoint" className="block text-xs font-medium text-[var(--text-primary)] mb-1">
                Endpoint
              </label>
              <select
                id="test-sender-endpoint"
                value={endpointId}
                onChange={(e) => setEndpointId(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs font-mono bg-[var(--bg-inset)] text-[var(--text-primary)] border border-[var(--border-hairline)] rounded-[var(--radius-control)]"
              >
                {endpoints.map((ep) => (
                  <option key={ep.id} value={ep.id}>
                    {ep.name} (/{ep.slug})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="test-sender-signature-mode" className="block text-xs font-medium text-[var(--text-primary)] mb-1">
                HMAC Signature Mode
              </label>
              <select
                id="test-sender-signature-mode"
                value={signatureMode}
                onChange={(e) =>
                  setSignatureMode(e.target.value as "valid" | "invalid" | "unsigned")
                }
                className="w-full px-2.5 py-1.5 text-xs bg-[var(--bg-inset)] text-[var(--text-primary)] border border-[var(--border-hairline)] rounded-[var(--radius-control)]"
              >
                <option value="valid">Valid HMAC signature</option>
                <option value="invalid">Invalid signature (test 401)</option>
                <option value="unsigned">Unsigned (no signature header)</option>
              </select>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1 gap-2">
              <label htmlFor="test-sender-idempotency-key" className="text-xs font-medium text-[var(--text-primary)]">
                Idempotency-Key header (optional)
              </label>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    setIdempotencyKey(`sim-${Date.now().toString(36)}`)
                  }
                  className="text-[11px] font-mono text-[var(--text-secondary)] hover:text-[var(--accent)] hover:underline cursor-pointer"
                >
                  Generate key
                </button>
                {lastIdempotencyKey && (
                  <button
                    type="button"
                    onClick={() => setIdempotencyKey(lastIdempotencyKey)}
                    className="text-[11px] font-mono text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline cursor-pointer"
                  >
                    Reuse last
                  </button>
                )}
              </div>
            </div>
            <input
              id="test-sender-idempotency-key"
              type="text"
              value={idempotencyKey}
              onChange={(e) => setIdempotencyKey(e.target.value)}
              placeholder="e.g. order-nf-4102-v1"
              className="w-full px-2.5 py-1.5 text-xs font-mono bg-[var(--bg-inset)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] border border-[var(--border-hairline)] rounded-[var(--radius-control)]"
            />
          </div>

          <div>
            <label htmlFor="test-sender-payload" className="block text-xs font-medium text-[var(--text-primary)] mb-1">
              JSON Payload
            </label>
            <textarea
              id="test-sender-payload"
              rows={11}
              value={payload}
              aria-invalid={Boolean(payloadError)}
              aria-describedby={payloadError ? "test-sender-payload-error" : undefined}
              onChange={(e) => {
                setPayload(e.target.value);
                if (payloadError) setPayloadError(null);
              }}
              className={`w-full px-2.5 py-2 text-xs font-mono bg-[var(--bg-inset)] text-[var(--text-primary)] border rounded-[var(--radius-control)] ${
                payloadError
                  ? "border-[var(--status-failed)] "
                  : "border-[var(--border-hairline)]"
              }`}
            />
            {payloadError && (
              <p
                id="test-sender-payload-error"
                role="alert"
                className="mt-1 text-xs text-[var(--status-failed)]"
              >
                {payloadError}
              </p>
            )}
          </div>

          <ProgressButton
            type="submit"
            busy={sending}
            busyLabel="Dispatching..."
            disabled={endpoints.length === 0}
            className="w-full py-2 text-xs font-medium bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--bg-canvas)] rounded-[var(--radius-control)]"
          >
            Send Test Webhook
          </ProgressButton>
          {endpoints.length === 0 && (
            <p className="text-[11px] text-[var(--text-secondary)]">
              Create an endpoint first in{" "}
              <Link
                href="/endpoints"
                className="text-[var(--text-secondary)] hover:text-[var(--accent)] hover:underline"
              >
                Endpoints
              </Link>
              .
            </p>
          )}
        </form>

        <section className="lg:col-span-6 space-y-4">
          <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[var(--radius-panel)] p-4 space-y-2.5">
            <h2 className="text-[13px] font-semibold tracking-tight text-[var(--text-primary)]">
              Ingest Response &amp; Live Delivery Trace
            </h2>

            {!responseInfo ? (
              <p className="text-xs text-[var(--text-secondary)]">
                Fire a test webhook on the left to watch it move through ingest, signature verification, destination filtering, and exponential-backoff retries.
              </p>
            ) : (
              <div className="space-y-3">
                <div className="p-3 bg-[var(--bg-raised)] border border-[var(--border-hairline)] rounded-[var(--radius-control)] text-xs space-y-1">
                  <div className="flex items-center justify-between font-mono">
                    <span className="font-semibold text-[var(--text-primary)]">
                      HTTP {responseInfo.httpStatus}
                    </span>
                    {responseInfo.deduplicated && <StatusBadge status="DEDUPLICATED" />}
                    {responseInfo.rejected && <StatusBadge status="REJECTED" />}
                  </div>
                  <div className="font-mono text-[11px] text-[var(--text-secondary)] break-all">
                    POST {responseInfo.ingestUrl}
                  </div>
                  <div className="text-[var(--text-primary)]">{responseInfo.message}</div>
                  {responseInfo.eventId && (
                    <div className="pt-1">
                      <Link
                        href={`/events?selected=${responseInfo.eventId}`}
                        className="text-xs font-mono text-[var(--text-secondary)] hover:text-[var(--accent)] hover:underline"
                      >
                        Open full event in Inspector -&gt;
                      </Link>
                    </div>
                  )}
                </div>

                {trackedEvent && (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-mono text-[var(--text-muted)] break-all">
                        EVENT {trackedEvent.id}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <StatusBadge status={trackedEvent.signatureStatus} />
                        <StatusBadge status={trackedEvent.status} />
                      </div>
                    </div>

                    {trackedEvent.deliveries.length === 0 ? (
                      <div className="p-3 text-xs text-[var(--text-secondary)] bg-[var(--bg-raised)] border border-[var(--border-hairline)] rounded-[var(--radius-control)]">
                        {trackedEvent.status === "REJECTED"
                          ? "No deliveries queued for this event. Signature verification failed, so the event was rejected."
                          : "No deliveries queued for this event. No active destination filter rules matched this payload."}
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {trackedEvent.deliveries.map((del) => (
                          <div
                            key={del.id}
                            className="border border-[var(--border-hairline)] bg-[var(--bg-rail)] rounded-[var(--radius-control)] p-3 space-y-2"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-[var(--text-primary)]">
                                {del.destination.name}
                              </span>
                              <StatusBadge status={del.status} />
                            </div>
                            <div className="text-[11px] font-mono text-[var(--text-secondary)] break-words">
                              Attempts: {del.attemptCount}/{del.maxAttempts}
                              {del.lastError ? ` · ${del.lastError}` : ""}
                            </div>

                            {del.attempts.length > 0 && (
                              <div className="space-y-1">
                                {del.attempts.map((att) => (
                                  <div
                                    key={att.id}
                                    className="px-2.5 py-1.5 text-[11px] font-mono bg-[var(--bg-raised)] border border-[var(--border-hairline)] rounded-[var(--radius-chip)] flex items-center justify-between gap-2"
                                  >
                                    <span>
                                      Attempt #{att.attemptNumber}: HTTP{" "}
                                      <strong
                                        className={
                                          att.success
                                            ? "text-[var(--status-delivered)]"
                                            : "text-[var(--status-failed)]"
                                        }
                                      >
                                        {att.responseStatus ?? "ERR"}
                                      </strong>
                                    </span>
                                    <span className="tabular-nums text-[var(--text-muted)]">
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
