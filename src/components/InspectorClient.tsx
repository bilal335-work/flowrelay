"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { EndpointRecord, EventRecord } from "@/lib/types";
import { ProgressButton } from "./controls/ProgressButton";
import { SegmentedControl } from "./controls/SegmentedControl";
import { Switch } from "./controls/Switch";
import { Logo } from "./Logo";
import { StatusBadge } from "./StatusBadge";
import {
  extractEventType,
  formatHttpStatusWithWord,
  formatTimeHms,
} from "./statusHelpers";

interface InspectorClientProps {
  initialEvents: EventRecord[];
  endpoints: EndpointRecord[];
  initialSelectedId?: string;
  initialEndpointFilter?: string;
  initialStatusFilter?: string;
}

function prettyJson(raw: string): string {
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

function parseHeaders(headersJson: string): Array<[string, string]> {
  try {
    const parsed = JSON.parse(headersJson) as Record<string, string>;
    return Object.entries(parsed);
  } catch {
    return [];
  }
}

interface PacketStep {
  key: string;
  label: string;
  stateLabel: string;
  tone: "delivered" | "retrying" | "failed" | "queued";
}

function buildPacketPath(evt: EventRecord): PacketStep[] {
  const rejected = evt.status === "REJECTED" || evt.signatureStatus === "INVALID";
  const filtered = evt.status === "FILTERED" || (!rejected && evt.deliveries.length === 0);
  const hasDeadLetter = evt.deliveries.some((d) => d.status === "DEAD_LETTER");
  const hasFailed = evt.deliveries.some((d) => d.status === "FAILED");
  const hasRetrying = evt.deliveries.some(
    (d) =>
      d.status === "RETRYING" ||
      d.status === "PENDING" ||
      d.status === "PROCESSING"
  );
  const allDelivered =
    evt.deliveries.length > 0 &&
    evt.deliveries.every((d) => d.status === "DELIVERED");

  const receiveStep: PacketStep = {
    key: "receive",
    label: "Receive",
    stateLabel: "Stored in SQLite",
    tone: "delivered",
  };

  const verifyStep: PacketStep = rejected
    ? { key: "verify", label: "Verify", stateLabel: "Rejected 401", tone: "failed" }
    : evt.signatureStatus === "VALID"
      ? { key: "verify", label: "Verify", stateLabel: "HMAC valid", tone: "delivered" }
      : { key: "verify", label: "Verify", stateLabel: "Unsigned", tone: "queued" };

  const routeStep: PacketStep = rejected
    ? { key: "route", label: "Route", stateLabel: "Blocked", tone: "failed" }
    : filtered
      ? { key: "route", label: "Route", stateLabel: "Filtered", tone: "queued" }
      : {
          key: "route",
          label: "Route",
          stateLabel: `${evt.deliveries.length} matched`,
          tone: "delivered",
        };

  let retryStep: PacketStep;
  if (rejected || filtered) {
    retryStep = { key: "retry", label: "Retry", stateLabel: "Skipped", tone: "queued" };
  } else if (allDelivered) {
    retryStep = { key: "retry", label: "Retry", stateLabel: "Delivered", tone: "delivered" };
  } else if (hasRetrying) {
    retryStep = { key: "retry", label: "Retry", stateLabel: "Retrying", tone: "retrying" };
  } else if (hasDeadLetter || hasFailed) {
    retryStep = { key: "retry", label: "Retry", stateLabel: "Exhausted", tone: "failed" };
  } else {
    retryStep = { key: "retry", label: "Retry", stateLabel: "Queued", tone: "queued" };
  }

  let dlqStep: PacketStep;
  if (hasDeadLetter) {
    dlqStep = { key: "dlq", label: "Dead letter", stateLabel: "Queued for replay", tone: "failed" };
  } else if (rejected || filtered) {
    dlqStep = { key: "dlq", label: "Dead letter", stateLabel: "Skipped", tone: "queued" };
  } else if (allDelivered) {
    dlqStep = { key: "dlq", label: "Dead letter", stateLabel: "Not needed", tone: "delivered" };
  } else {
    dlqStep = { key: "dlq", label: "Dead letter", stateLabel: "Standby", tone: "queued" };
  }

  return [receiveStep, verifyStep, routeStep, retryStep, dlqStep];
}

const STEP_BAR: Record<PacketStep["tone"], string> = {
  delivered: "bg-[#16a34a]",
  retrying: "bg-[#d97706]",
  failed: "bg-[#e11d48]",
  queued: "bg-[#cbd5e1]",
};

const STEP_BG: Record<PacketStep["tone"], string> = {
  delivered: "bg-[#ecfdf3]/60 border-[#bbf7d0]/80",
  retrying: "bg-[#fffbeb]/80 border-[#fde68a]/90",
  failed: "bg-[#fff1f2]/80 border-[#fecdd3]/90",
  queued: "bg-[#f8f9fb] border-[var(--border-hairline)]",
};

const STEP_TEXT: Record<PacketStep["tone"], string> = {
  delivered: "text-[#15803d]",
  retrying: "text-[#b45309]",
  failed: "text-[#e11d48]",
  queued: "text-[var(--text-muted)]",
};

export function InspectorClient({
  initialEvents,
  endpoints,
  initialSelectedId,
  initialEndpointFilter = "",
  initialStatusFilter = "",
}: InspectorClientProps) {
  const router = useRouter();
  const [events, setEvents] = useState<EventRecord[]>(initialEvents);
  const [selectedId, setSelectedId] = useState<string>(
    initialSelectedId || initialEvents[0]?.id || ""
  );
  const [endpointFilter, setEndpointFilter] = useState<string>(initialEndpointFilter);
  const [statusFilter, setStatusFilter] = useState<string>(initialStatusFilter);
  const [autoPoll, setAutoPoll] = useState<boolean>(true);
  const [showRawBody, setShowRawBody] = useState<boolean>(false);
  const [replayingId, setReplayingId] = useState<string | null>(null);
  const [replayFeedback, setReplayFeedback] = useState<string | null>(null);
  const [copiedPayload, setCopiedPayload] = useState<boolean>(false);
  const [loadingEvents, setLoadingEvents] = useState<boolean>(
    Boolean(initialEndpointFilter || initialStatusFilter)
  );
  const [loadFailed, setLoadFailed] = useState<boolean>(false);
  const [loadCounter, setLoadCounter] = useState<number>(0);
  const loadingEventsRef = useRef<boolean>(false);

  const fetchEvents = useCallback(
    async (
      nextEndpoint = endpointFilter,
      nextStatus = statusFilter,
      showSkeleton = false
    ) => {
      if (showSkeleton) {
        loadingEventsRef.current = true;
        setLoadingEvents(true);
        setLoadFailed(false);
      }

      const params = new URLSearchParams();
      params.set("limit", "40");
      if (nextEndpoint) params.set("endpointId", nextEndpoint);
      if (nextStatus) params.set("status", nextStatus);

      try {
        const res = await fetch(`/api/events?${params.toString()}`, {
          cache: "no-store",
        });
        if (!res.ok) {
          if (showSkeleton) {
            setLoadFailed(true);
            setEvents([]);
            setLoadCounter((c) => c + 1);
          }
          return;
        }
        const data = await res.json();
        const incoming: EventRecord[] = data.events ?? [];
        setEvents(incoming);
        setSelectedId((prev) =>
          incoming.some((e) => e.id === prev) ? prev : incoming[0]?.id || ""
        );
        if (showSkeleton) {
          setLoadCounter((c) => c + 1);
        }
      } catch {
        if (showSkeleton) {
          setLoadFailed(true);
          setEvents([]);
          setLoadCounter((c) => c + 1);
        }
      } finally {
        if (showSkeleton) {
          loadingEventsRef.current = false;
          setLoadingEvents(false);
        }
      }
    },
    [endpointFilter, statusFilter]
  );

  useEffect(() => {
    if (!autoPoll) return;
    const timer = setInterval(() => {
      if (!loadingEventsRef.current) {
        void fetchEvents(endpointFilter, statusFilter, false);
      }
    }, 2000);
    return () => clearInterval(timer);
  }, [autoPoll, endpointFilter, statusFilter, fetchEvents]);

  useEffect(() => {
    if (!initialEndpointFilter && !initialStatusFilter) return;
    let active = true;
    loadingEventsRef.current = true;

    const params = new URLSearchParams();
    params.set("limit", "40");
    if (initialEndpointFilter) params.set("endpointId", initialEndpointFilter);
    if (initialStatusFilter) params.set("status", initialStatusFilter);

    void (async () => {
      try {
        const res = await fetch(`/api/events?${params.toString()}`, {
          cache: "no-store",
        });
        if (!active) return;
        if (!res.ok) {
          setLoadFailed(true);
          setEvents([]);
        } else {
          setLoadFailed(false);
          const data = await res.json();
          const incoming: EventRecord[] = data.events ?? [];
          setEvents(incoming);
          setSelectedId((prev) =>
            incoming.some((e) => e.id === prev) ? prev : incoming[0]?.id || ""
          );
        }
      } catch {
        if (!active) return;
        setLoadFailed(true);
      }
      loadingEventsRef.current = false;
      setLoadingEvents(false);
    })();

    return () => {
      active = false;
    };
  }, [initialEndpointFilter, initialStatusFilter]);

  useEffect(() => {
    const params = new URLSearchParams();
    if (endpointFilter) params.set("endpoint", endpointFilter);
    if (statusFilter) params.set("status", statusFilter);
    if (selectedId) params.set("selected", selectedId);
    const qs = params.toString();
    const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
    window.history.replaceState(null, "", nextUrl);
  }, [endpointFilter, statusFilter, selectedId]);

  const selectedEvent = useMemo(() => {
    return events.find((e) => e.id === selectedId) ?? events[0] ?? null;
  }, [events, selectedId]);

  async function handleReplay(deliveryId: string) {
    setReplayingId(deliveryId);
    setReplayFeedback(null);
    try {
      const res = await fetch(`/api/deliveries/${deliveryId}/replay`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        setReplayFeedback(data.error || "Replay failed.");
      } else {
        setReplayFeedback(data.message || "Replay executed.");
      }
      await fetchEvents(endpointFilter, statusFilter, false);
      router.refresh();
    } catch {
      setReplayFeedback("Network error while requesting replay.");
    } finally {
      setReplayingId(null);
    }
  }

  async function handleCopyPayload() {
    if (!selectedEvent) return;
    try {
      await navigator.clipboard.writeText(
        showRawBody ? selectedEvent.rawBody : prettyJson(selectedEvent.rawBody)
      );
      setCopiedPayload(true);
      setTimeout(() => setCopiedPayload(false), 1600);
    } catch {
      // Ignore clipboard failures
    }
  }

  return (
    <div className="space-y-5">
      {/* Zentra-style Header + Pill Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <h1 className="text-[32px] sm:text-[36px] font-medium leading-none tracking-[-0.03em] text-[var(--text-primary)]">
            Inspector
          </h1>
          <span className="h-7 px-3 rounded-full bg-white border border-[var(--border-hairline)] shadow-[0_1px_2px_rgba(15,23,42,0.03)] inline-flex items-center text-[12px] font-mono tabular-nums text-[var(--text-secondary)]">
            {events.length} events
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            id="inspector-endpoint-filter"
            value={endpointFilter}
            onChange={(e) => {
              const next = e.target.value;
              setEndpointFilter(next);
              void fetchEvents(next, statusFilter, true);
            }}
            aria-label="Filter by endpoint"
            className="h-9 px-3.5 rounded-full bg-white border border-[var(--border-hairline)] hover:border-[var(--border-strong)] text-[12.5px] font-medium text-[var(--text-primary)] shadow-[0_1px_2px_rgba(15,23,42,0.02)] cursor-pointer"
          >
            <option value="">All endpoints</option>
            {endpoints.map((ep) => (
              <option key={ep.id} value={ep.id}>
                {ep.name} (/{ep.slug})
              </option>
            ))}
          </select>

          <select
            id="inspector-status-filter"
            value={statusFilter}
            onChange={(e) => {
              const next = e.target.value;
              setStatusFilter(next);
              void fetchEvents(endpointFilter, next, true);
            }}
            aria-label="Filter by status"
            className="h-9 px-3.5 rounded-full bg-white border border-[var(--border-hairline)] hover:border-[var(--border-strong)] text-[12.5px] font-medium text-[var(--text-primary)] shadow-[0_1px_2px_rgba(15,23,42,0.02)] cursor-pointer"
          >
            <option value="">All statuses</option>
            <option value="DELIVERED">Delivered</option>
            <option value="RETRYING">Retrying</option>
            <option value="QUEUED">Queued</option>
            <option value="PARTIAL">Partial</option>
            <option value="FAILED">Failed</option>
            <option value="FILTERED">Filtered</option>
            <option value="REJECTED">Rejected</option>
          </select>

          <div className="h-9 px-3.5 rounded-full bg-white border border-[var(--border-hairline)] shadow-[0_1px_2px_rgba(15,23,42,0.02)] inline-flex items-center">
            <Switch
              checked={autoPoll}
              onChange={setAutoPoll}
              className="text-[12.5px] text-[var(--text-secondary)]"
              label={<span>Live 2s</span>}
            />
          </div>

          <button
            type="button"
            onClick={() => void fetchEvents(endpointFilter, statusFilter, true)}
            className="h-9 px-4 rounded-full bg-[#eceef2] hover:bg-[#e2e5eb] text-[12.5px] font-medium text-[var(--text-primary)] cursor-pointer"
          >
            Refresh
          </button>
        </div>
      </div>

      {/* Full-width Zentra Master-Detail Bento */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Event Stream Card */}
        <aside className="lg:col-span-4 fr-card overflow-hidden">
          <div className="px-5 py-4 border-b border-[var(--border-hairline)] flex items-center justify-between">
            <span className="text-[14.5px] font-medium text-[var(--text-primary)]">
              Event stream
            </span>
            <span className="text-[11.5px] text-[var(--text-muted)]">Newest first</span>
          </div>

          <div aria-busy={loadingEvents}>
            {loadingEvents ? (
              <div className="p-4 space-y-3">
                <span className="sr-only" role="status">Loading events</span>
                {Array.from({ length: 5 }, (_, idx) => (
                  <div key={idx} className="p-3.5 rounded-[14px] bg-[#f8f9fb] space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="fr-skeleton h-3.5 w-32 rounded-full" />
                      <span className="fr-skeleton h-5 w-16 rounded-full" />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="fr-skeleton h-3 w-24 rounded-full" />
                      <span className="fr-skeleton h-3 w-14 rounded-full" />
                    </div>
                  </div>
                ))}
              </div>
            ) : events.length === 0 ? (
              <div
                key={loadCounter}
                className={`p-6 text-[13.5px] text-[var(--text-secondary)] space-y-3${
                  loadCounter > 0 ? " fr-handoff-in" : ""
                }`}
              >
                {loadFailed ? (
                  <>
                    <p>Could not load events. Check your connection, then retry.</p>
                    <button
                      type="button"
                      onClick={() => void fetchEvents(endpointFilter, statusFilter, true)}
                      className="h-9 px-4 rounded-full bg-[#141518] text-white text-[12.5px] font-medium cursor-pointer"
                    >
                      Retry
                    </button>
                  </>
                ) : endpointFilter || statusFilter ? (
                  <>
                    <p>No events match these filters.</p>
                    <button
                      type="button"
                      onClick={() => {
                        setEndpointFilter("");
                        setStatusFilter("");
                        void fetchEvents("", "", true);
                      }}
                      className="h-9 px-4 rounded-full bg-[#141518] text-white text-[12.5px] font-medium cursor-pointer"
                    >
                      Clear filters
                    </button>
                  </>
                ) : (
                  <div className="flex flex-col items-start gap-3">
                    <Logo size={28} className="rounded-[8px]" />
                    <p>
                      No events yet. Send a sample webhook in{" "}
                      <Link href="/test-sender" className="text-[#2563eb] font-medium hover:underline">
                        Test sender →
                      </Link>
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <div
                key={loadCounter}
                data-lenis-prevent
                className={`p-3 space-y-1.5 max-h-[760px] overflow-y-auto${
                  loadCounter > 0 ? " fr-handoff-in" : ""
                }`}
              >
                {events.map((evt) => {
                  const isSelected = selectedEvent?.id === evt.id;
                  const eventType = extractEventType(evt.rawBody);
                  const latestCode =
                    evt.status === "REJECTED"
                      ? 401
                      : evt.deliveries.find((d) => d.lastStatusCode !== null)
                          ?.lastStatusCode ?? null;

                  return (
                    <button
                      key={evt.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => {
                        setSelectedId(evt.id);
                        setReplayFeedback(null);
                      }}
                      className={`w-full text-left p-3.5 rounded-[16px] border transition-all cursor-pointer space-y-1.5 ${
                        isSelected
                          ? "bg-[#eff6ff] border-[#bfdbfe] shadow-[0_2px_10px_rgba(37,99,235,0.08)]"
                          : "bg-[#f8f9fb]/70 border-transparent hover:bg-[#f1f3f6]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`font-mono text-[12.5px] truncate ${
                            isSelected ? "font-semibold text-[#1e3a8a]" : "font-medium text-[var(--text-primary)]"
                          }`}
                        >
                          {eventType ?? evt.id.slice(0, 14)}
                        </span>
                        <StatusBadge status={evt.status} code={latestCode} />
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[11.5px] font-mono">
                        <span className="text-[var(--text-secondary)] truncate">
                          /{evt.endpoint.slug}
                        </span>
                        <span className="tabular-nums text-[var(--text-muted)] shrink-0">
                          {formatTimeHms(evt.receivedAt)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                        <span className="font-mono truncate">{evt.id.slice(0, 14)}</span>
                        <span className="shrink-0">
                          {evt.deliveries.length} dest · {evt.signatureStatus.toLowerCase()}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </aside>

        {/* Right Event Detail Bento */}
        <section className="lg:col-span-8 space-y-5">
          {!selectedEvent ? (
            <div className="fr-card p-8 text-[14px] text-[var(--text-secondary)]">
              Select an event from the stream to inspect its payload, routing path, and delivery attempts.
            </div>
          ) : (
            <div key={selectedEvent.id} className="fr-page-dissolve space-y-5">
              {/* Top Summary + 5-Stage Pipeline Card */}
              <div className="fr-card p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-[18px] font-mono font-semibold text-[var(--text-primary)] break-all">
                        {extractEventType(selectedEvent.rawBody) ?? selectedEvent.id}
                      </h2>
                      <StatusBadge status={selectedEvent.status} />
                      <StatusBadge status={selectedEvent.signatureStatus} />
                    </div>
                    <div className="text-[12.5px] text-[var(--text-secondary)] font-mono break-all">
                      {selectedEvent.endpoint.name} · POST /api/ingest/{selectedEvent.endpoint.slug}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 text-[11.5px] font-mono">
                    <span className="px-3 py-1 rounded-full bg-[#f4f5f7] text-[var(--text-secondary)]">
                      ID: {selectedEvent.id.slice(0, 14)}
                    </span>
                    <span className="px-3 py-1 rounded-full bg-[#f4f5f7] text-[var(--text-secondary)]">
                      {formatTimeHms(selectedEvent.receivedAt)}
                    </span>
                    {selectedEvent.idempotencyKey && (
                      <span className="px-3 py-1 rounded-full bg-[#eff6ff] text-[#2563eb]">
                        Key: {selectedEvent.idempotencyKey}
                      </span>
                    )}
                  </div>
                </div>

                {/* Zentra 5-Stage Pipeline Strip */}
                <ol
                  aria-label="Delivery path"
                  className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 list-none p-0 m-0"
                >
                  {buildPacketPath(selectedEvent).map((step) => (
                    <li
                      key={step.key}
                      className={`rounded-[14px] border p-3 space-y-1.5 ${STEP_BG[step.tone]}`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-[12px] font-semibold text-[var(--text-primary)] truncate">
                          {step.label}
                        </span>
                        <span className={`w-2 h-2 rounded-full shrink-0 ${STEP_BAR[step.tone]}`} />
                      </div>
                      <div className={`text-[11.5px] font-medium truncate ${STEP_TEXT[step.tone]}`}>
                        {step.stateLabel}
                      </div>
                    </li>
                  ))}
                </ol>

                {replayFeedback && (
                  <div className="fr-handoff-in px-4 py-2.5 text-[12.5px] font-medium bg-[#ecfdf3] border border-[#bbf7d0] text-[#15803d] rounded-[14px]">
                    {replayFeedback}
                  </div>
                )}
              </div>

              {/* Delivery Attempts Card */}
              <div className="fr-card overflow-hidden">
                <div className="px-6 py-4 border-b border-[var(--border-hairline)] flex items-center justify-between">
                  <h3 className="text-[15px] font-medium text-[var(--text-primary)]">
                    Delivery attempts ({selectedEvent.deliveries.length})
                  </h3>
                  <span className="text-[12px] font-mono text-[var(--text-muted)]">
                    Source IP: {selectedEvent.sourceIp || "local"}
                  </span>
                </div>

                {selectedEvent.deliveries.length === 0 ? (
                  <div className="p-6 text-[13.5px] text-[var(--text-secondary)]">
                    {selectedEvent.status === "REJECTED"
                      ? "Event was rejected at ingest due to signature verification; no deliveries were queued."
                      : "No active destinations matched this event's filter rules."}
                  </div>
                ) : (
                  <div className="p-5 space-y-4">
                    {selectedEvent.deliveries.map((del) => {
                      const showNextAttempt =
                        del.status === "RETRYING" || del.status === "PENDING";
                      return (
                        <div
                          key={del.id}
                          className="rounded-[18px] bg-[#f8f9fb] border border-[var(--border-hairline)] overflow-hidden"
                        >
                          <div className="p-4 sm:px-5 flex flex-wrap items-start justify-between gap-3 bg-white border-b border-[var(--border-hairline)]">
                            <div className="min-w-0 space-y-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-[14px] font-semibold text-[var(--text-primary)]">
                                  {del.destination.name}
                                </span>
                                <StatusBadge
                                  status={del.status}
                                  code={del.lastStatusCode}
                                />
                              </div>
                              <div className="text-[11.5px] font-mono text-[var(--text-secondary)] break-all">
                                POST {del.destination.url}
                              </div>
                              <div className="text-[11px] font-mono text-[var(--text-muted)] break-all">
                                Attempts {del.attemptCount}/{del.maxAttempts}
                                {del.replayCount > 0 ? ` · Replays: ${del.replayCount}` : ""}
                                {showNextAttempt
                                  ? ` · Next attempt: ${formatTimeHms(del.nextAttemptAt)}`
                                  : ""}
                              </div>
                            </div>

                            <ProgressButton
                              type="button"
                              busy={replayingId === del.id}
                              busyLabel="Replaying..."
                              disabled={del.status === "PROCESSING"}
                              onClick={() => void handleReplay(del.id)}
                              className="h-9 px-4 rounded-full text-[12.5px] font-semibold bg-[#141518] hover:bg-[#27292f] text-white shrink-0"
                            >
                              Replay delivery →
                            </ProgressButton>
                          </div>

                          {del.lastError && del.status !== "DELIVERED" && (
                            <div className="mx-4 mt-3 px-3.5 py-2 text-[12px] font-mono bg-[#fff1f2] border border-[#fecdd3] text-[#e11d48] rounded-[12px]">
                              Last error: {del.lastError}
                            </div>
                          )}

                          {del.attempts.length > 0 && (
                            <div className="overflow-x-auto">
                              <table className="fr-table w-full text-left border-collapse text-[12px]">
                                <thead>
                                  <tr className="border-b border-[var(--border-hairline)] text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--text-muted)]">
                                    <th className="py-2.5 px-3 text-right w-10">#</th>
                                    <th className="py-2.5 px-3">Mode</th>
                                    <th className="py-2.5 px-3">Status</th>
                                    <th className="py-2.5 px-3 text-right">Latency</th>
                                    <th className="py-2.5 px-3 text-right">Time</th>
                                    <th className="py-2.5 px-3">Response</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-[var(--border-hairline)] font-mono text-[11.5px]">
                                  {del.attempts.map((att) => (
                                    <tr key={att.id} className="hover:bg-white transition-colors">
                                      <td className="py-2.5 px-3 text-right tabular-nums text-[var(--text-primary)]">
                                        {att.attemptNumber}
                                      </td>
                                      <td className="py-2.5 px-3 text-[var(--text-secondary)]">
                                        {att.isReplay ? "Replay" : "Auto"}
                                      </td>
                                      <td
                                        className={`py-2.5 px-3 font-semibold whitespace-nowrap ${
                                          att.success
                                            ? "text-[var(--status-delivered)]"
                                            : "text-[var(--status-failed)]"
                                        }`}
                                      >
                                        {formatHttpStatusWithWord(att.responseStatus)}
                                      </td>
                                      <td className="py-2.5 px-3 text-right tabular-nums text-[var(--text-secondary)]">
                                        {att.durationMs}ms
                                      </td>
                                      <td className="py-2.5 px-3 text-right tabular-nums text-[var(--text-muted)] whitespace-nowrap">
                                        {formatTimeHms(att.attemptedAt)}
                                      </td>
                                      <td className="py-2.5 px-3 text-[var(--text-secondary)] max-w-[340px] truncate">
                                        {att.responseBodySnippet || att.errorMessage || "-"}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Payload & Headers Cards side by side */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="fr-card overflow-hidden flex flex-col">
                  <div className="px-5 py-3.5 border-b border-[var(--border-hairline)] flex items-center justify-between gap-2">
                    <span className="text-[14px] font-medium text-[var(--text-primary)]">
                      Inbound payload
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleCopyPayload}
                        className="px-2.5 py-1 rounded-full bg-[#f4f5f7] hover:bg-[#e5e8ee] text-[11.5px] font-medium text-[var(--text-secondary)] cursor-pointer"
                      >
                        {copiedPayload ? "Copied" : "Copy"}
                      </button>
                      <SegmentedControl
                        ariaLabel="Payload format"
                        options={[
                          { value: "formatted", label: "Formatted" },
                          { value: "raw", label: "Raw" },
                        ]}
                        value={showRawBody ? "raw" : "formatted"}
                        onChange={(next) => setShowRawBody(next === "raw")}
                      />
                    </div>
                  </div>
                  <pre
                    data-lenis-prevent
                    className="p-4 text-[12px] font-mono text-[var(--text-primary)] overflow-auto max-h-72 leading-relaxed bg-[#f8f9fb] flex-1 m-0"
                  >
                    {showRawBody
                      ? selectedEvent.rawBody
                      : prettyJson(selectedEvent.rawBody)}
                  </pre>
                </div>

                <div className="fr-card overflow-hidden flex flex-col">
                  <div className="px-5 py-3.5 border-b border-[var(--border-hairline)] flex items-center justify-between">
                    <span className="text-[14px] font-medium text-[var(--text-primary)]">
                      Inbound headers
                    </span>
                    <span className="text-[11.5px] font-mono text-[var(--text-muted)]">
                      Sanitized
                    </span>
                  </div>
                  <div
                    data-lenis-prevent
                    className="divide-y divide-[var(--border-hairline)] max-h-72 overflow-y-auto text-[11.5px] font-mono bg-[#f8f9fb] flex-1"
                  >
                    {parseHeaders(selectedEvent.headersJson).map(([key, val]) => (
                      <div key={key} className="px-5 py-2.5 grid grid-cols-12 gap-2">
                        <span
                          className="col-span-5 text-[var(--text-secondary)] truncate"
                          title={key}
                        >
                          {key}
                        </span>
                        <span className="col-span-7 text-[var(--text-primary)] break-all">
                          {val}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
