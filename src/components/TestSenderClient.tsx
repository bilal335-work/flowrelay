"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { EndpointRecord, EventRecord } from "@/lib/types";
import { ProgressButton } from "./controls/ProgressButton";
import { Logo } from "./Logo";
import { StatusBadge } from "./StatusBadge";

const PRESETS = [
  {
    id: "standard-retry",
    tag: "/standard-retry",
    label: "Standard Order (503 → 200 retry)",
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
    tag: "/rush-dead-letter",
    label: "Rush Order (502 → Dead letter)",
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
    tag: "/draft-filtered",
    label: "Draft Quote (filtered out)",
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
    tag: "/tampered-401",
    label: "Tampered HMAC (401 reject)",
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
  const [activePresetId, setActivePresetId] = useState<string>(PRESETS[0].id);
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
    setActivePresetId(presetId);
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
      {/* Zentra Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <h1 className="text-[32px] sm:text-[36px] font-medium leading-none tracking-[-0.03em] text-[var(--text-primary)]">
            Test sender
          </h1>
          <span className="h-7 px-3 rounded-full bg-[#eff6ff] border border-[#bfdbfe] inline-flex items-center text-[12px] font-medium text-[#2563eb]">
            Local simulation
          </span>
        </div>

        <Link
          href="/events"
          className="h-9 px-4 rounded-full bg-[#eceef2] hover:bg-[#e2e5eb] text-[12.5px] font-medium text-[var(--text-primary)] inline-flex items-center gap-1.5"
        >
          <span>Open inspector</span>
          <span>→</span>
        </Link>
      </div>

      {/* Main 12-col Zentra Bento */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <form onSubmit={handleSubmit} className="lg:col-span-6 fr-card overflow-hidden">
          {/* Top Frosted-Blue Scenario Preset Picker */}
          <div className="p-5 bg-gradient-to-r from-[#eef5ff] via-[#e7f0ff] to-[#eff6ff] border-b border-[#dbeafe] space-y-2.5">
            <div className="text-[12px] font-medium text-[#1e3a8a]">
              Choose a scenario preset
            </div>
            <div className="flex flex-wrap gap-2">
              {PRESETS.map((p) => {
                const isSelected = activePresetId === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applyPreset(p.id)}
                    className={`px-3 py-1.5 rounded-[10px] font-mono text-[12px] font-medium transition-all cursor-pointer ${
                      isSelected
                        ? "bg-[#fef3c7] text-[#92400e] border border-[#fcd34d] shadow-xs"
                        : "bg-white/90 text-[#4b5160] border border-[#dbeafe] hover:bg-white"
                    }`}
                  >
                    {p.tag}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="p-6 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="test-sender-endpoint" className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5">
                  Target endpoint
                </label>
                <select
                  id="test-sender-endpoint"
                  value={endpointId}
                  onChange={(e) => setEndpointId(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-[12.5px] font-mono bg-[var(--bg-inset)] text-[var(--text-primary)] border border-[var(--border-hairline)] rounded-[12px]"
                >
                  {endpoints.map((ep) => (
                    <option key={ep.id} value={ep.id}>
                      {ep.name} (/{ep.slug})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="test-sender-signature-mode" className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5">
                  HMAC signature mode
                </label>
                <select
                  id="test-sender-signature-mode"
                  value={signatureMode}
                  onChange={(e) =>
                    setSignatureMode(e.target.value as "valid" | "invalid" | "unsigned")
                  }
                  className="w-full px-3.5 py-2.5 text-[12.5px] bg-[var(--bg-inset)] text-[var(--text-primary)] border border-[var(--border-hairline)] rounded-[12px]"
                >
                  <option value="valid">Valid HMAC signature</option>
                  <option value="invalid">Invalid signature (test 401)</option>
                  <option value="unsigned">Unsigned (no header)</option>
                </select>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5 gap-2">
                <label htmlFor="test-sender-idempotency-key" className="text-[12px] font-medium text-[var(--text-secondary)]">
                  Idempotency key header (optional)
                </label>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setIdempotencyKey(`sim-${Date.now().toString(36)}`)}
                    className="text-[12px] font-medium text-[#2563eb] hover:underline cursor-pointer"
                  >
                    Generate key
                  </button>
                  {lastIdempotencyKey && (
                    <button
                      type="button"
                      onClick={() => setIdempotencyKey(lastIdempotencyKey)}
                      className="text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline cursor-pointer"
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
                className="w-full px-3.5 py-2.5 text-[12.5px] font-mono bg-[var(--bg-inset)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] border border-[var(--border-hairline)] rounded-[12px]"
              />
            </div>

            <div>
              <label htmlFor="test-sender-payload" className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5">
                JSON payload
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
                className={`w-full px-4 py-3 text-[12.5px] font-mono bg-[var(--bg-inset)] text-[var(--text-primary)] border rounded-[14px] leading-relaxed ${
                  payloadError
                    ? "border-[var(--status-failed)]"
                    : "border-[var(--border-hairline)]"
                }`}
              />
              {payloadError && (
                <p id="test-sender-payload-error" role="alert" className="mt-1.5 text-[12px] text-[var(--status-failed)]">
                  {payloadError}
                </p>
              )}
            </div>

            <ProgressButton
              type="submit"
              busy={sending}
              busyLabel="Dispatching signed webhook..."
              disabled={endpoints.length === 0}
              className="w-full h-11 rounded-full text-[13.5px] font-semibold bg-[#141518] hover:bg-[#27292f] text-white"
            >
              Send test webhook →
            </ProgressButton>
            {endpoints.length === 0 && (
              <p className="text-[12px] text-[var(--text-secondary)]">
                Create an endpoint first in{" "}
                <Link href="/endpoints" className="text-[#2563eb] hover:underline">
                  Endpoints
                </Link>
                .
              </p>
            )}
          </div>
        </form>

        {/* Right Live Delivery Trace Card */}
        <section className="lg:col-span-6 fr-card overflow-hidden">
          <div className="px-6 py-4 border-b border-[var(--border-hairline)] flex items-center justify-between">
            <h2 className="text-[15.5px] font-medium text-[var(--text-primary)]">
              Live delivery trace
            </h2>
            {trackedEvent && (
              <div className="flex items-center gap-1.5">
                <StatusBadge status={trackedEvent.signatureStatus} />
                <StatusBadge status={trackedEvent.status} />
              </div>
            )}
          </div>

          <div className="p-6 space-y-4">
            {!responseInfo ? (
              <div className="p-6 rounded-[18px] bg-[#f8f9fb] border border-[var(--border-hairline)] space-y-3">
                <div className="flex items-center gap-3">
                  <Logo size={30} className="rounded-[9px]" />
                  <div className="text-[14.5px] font-semibold text-[var(--text-primary)]">
                    Ready to dispatch
                  </div>
                </div>
                <p className="text-[13px] text-[var(--text-secondary)] m-0 leading-relaxed">
                  Pick a preset on the left and click <strong>Send test webhook</strong>. FlowRelay will POST to the real ingest route, verify HMAC, evaluate filter rules, and stream live retry attempts here every second.
                </p>
                <div className="pt-2 space-y-2">
                  <div className="flex items-center justify-between text-[12px] text-[var(--text-muted)]">
                    <span>Ledger Receiver</span>
                    <span className="font-mono text-[#16a34a] font-semibold">200 OK</span>
                  </div>
                  <div className="flex items-center justify-between text-[12px] text-[var(--text-muted)]">
                    <span>Shop Floor Sync</span>
                    <span className="font-mono text-[#d97706] font-semibold">503 → 200 retry</span>
                  </div>
                  <div className="flex items-center justify-between text-[12px] text-[var(--text-muted)]">
                    <span>Legacy ERP Bridge</span>
                    <span className="font-mono text-[#e11d48] font-semibold">502 → DLQ</span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="fr-handoff-in space-y-4">
                <div className="p-4 rounded-[18px] bg-[#eff6ff] border border-[#bfdbfe] text-[13px] space-y-1.5">
                  <div className="flex items-center justify-between font-mono">
                    <span className="font-semibold text-[#1e3a8a]">
                      HTTP {responseInfo.httpStatus}
                    </span>
                    {responseInfo.deduplicated && <StatusBadge status="DEDUPLICATED" />}
                    {responseInfo.rejected && <StatusBadge status="REJECTED" />}
                  </div>
                  <div className="font-mono text-[11.5px] text-[#3b558c] break-all">
                    POST {responseInfo.ingestUrl}
                  </div>
                  <div className="text-[#111318]">{responseInfo.message}</div>
                  {responseInfo.eventId && (
                    <div className="pt-1">
                      <Link
                        href={`/events?selected=${responseInfo.eventId}`}
                        className="text-[12.5px] font-semibold text-[#2563eb] hover:underline"
                      >
                        Open full event in Inspector →
                      </Link>
                    </div>
                  )}
                </div>

                {trackedEvent && (
                  <div className="space-y-3">
                    {trackedEvent.deliveries.length === 0 ? (
                      <div className="p-4 text-[13px] text-[var(--text-secondary)] bg-[#f8f9fb] border border-[var(--border-hairline)] rounded-[16px]">
                        {trackedEvent.status === "REJECTED"
                          ? "No deliveries queued. Signature verification failed, so the event was rejected."
                          : "No deliveries queued. No active destination filter rules matched this payload."}
                      </div>
                    ) : (
                      trackedEvent.deliveries.map((del) => (
                        <div
                          key={del.id}
                          className="rounded-[18px] bg-[#f8f9fb] border border-[var(--border-hairline)] p-4 space-y-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[13.5px] font-semibold text-[var(--text-primary)]">
                              {del.destination.name}
                            </span>
                            <StatusBadge status={del.status} />
                          </div>
                          <div className="text-[11.5px] font-mono text-[var(--text-secondary)] break-words">
                            Attempts: {del.attemptCount}/{del.maxAttempts}
                            {del.lastError ? ` · ${del.lastError}` : ""}
                          </div>

                          {del.attempts.length > 0 && (
                            <div className="rounded-[12px] bg-white border border-[var(--border-hairline)] divide-y divide-[var(--border-hairline)]">
                              {del.attempts.map((att) => (
                                <div
                                  key={att.id}
                                  className="px-3.5 py-2 text-[11.5px] font-mono flex items-center justify-between gap-2"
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
                      ))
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
