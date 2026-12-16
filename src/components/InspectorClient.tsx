"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { EndpointRecord, EventRecord } from "@/lib/types";
import { ProgressButton } from "./controls/ProgressButton";
import { SegmentedControl } from "./controls/SegmentedControl";
import { Switch } from "./controls/Switch";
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
    stateLabel: "Stored",
    tone: "delivered",
  };

  const verifyStep: PacketStep = rejected
    ? {
        key: "verify",
        label: "Verify",
        stateLabel: "Rejected 401",
        tone: "failed",
      }
    : evt.signatureStatus === "VALID"
      ? {
          key: "verify",
          label: "Verify",
          stateLabel: "HMAC valid",
          tone: "delivered",
        }
      : {
          key: "verify",
          label: "Verify",
          stateLabel: "Unsigned",
          tone: "queued",
        };

  const routeStep: PacketStep = rejected
    ? {
        key: "route",
        label: "Route",
        stateLabel: "Blocked",
        tone: "failed",
      }
    : filtered
      ? {
          key: "route",
          label: "Route",
          stateLabel: "Filtered",
          tone: "queued",
        }
      : {
          key: "route",
          label: "Route",
          stateLabel: `${evt.deliveries.length} matched`,
          tone: "delivered",
        };

  let retryStep: PacketStep;
  if (rejected || filtered) {
    retryStep = {
      key: "retry",
      label: "Retry",
      stateLabel: "Skipped",
      tone: "queued",
    };
  } else if (allDelivered) {
    retryStep = {
      key: "retry",
      label: "Retry",
      stateLabel: "Delivered",
      tone: "delivered",
    };
  } else if (hasRetrying) {
    retryStep = {
      key: "retry",
      label: "Retry",
      stateLabel: "Retrying",
      tone: "retrying",
    };
  } else if (hasDeadLetter || hasFailed) {
    retryStep = {
      key: "retry",
      label: "Retry",
      stateLabel: "Exhausted",
      tone: "failed",
    };
  } else {
    retryStep = {
      key: "retry",
      label: "Retry",
      stateLabel: "Queued",
      tone: "queued",
    };
  }

  let dlqStep: PacketStep;
  if (hasDeadLetter) {
    dlqStep = {
      key: "dead-letter",
      label: "Dead letter",
      stateLabel: "Parked",
      tone: "failed",
    };
  } else if (allDelivered) {
    dlqStep = {
      key: "dead-letter",
      label: "Dead letter",
      stateLabel: "Not needed",
      tone: "delivered",
    };
  } else {
    dlqStep = {
      key: "dead-letter",
      label: "Dead letter",
      stateLabel: "Standby",
      tone: "queued",
    };
  }

  return [receiveStep, verifyStep, routeStep, retryStep, dlqStep];
}

const STEP_TONE_DOT: Record<PacketStep["tone"], string> = {
  delivered: "bg-[var(--status-delivered)]",
  retrying: "bg-[var(--status-retrying)]",
  failed: "bg-[var(--status-failed)]",
  queued: "bg-[var(--status-queued)]",
};

const STEP_TONE_TEXT: Record<PacketStep["tone"], string> = {
  delivered: "text-[var(--status-delivered)]",
  retrying: "text-[var(--status-retrying)]",
  failed: "text-[var(--status-failed)]",
  queued: "text-[var(--text-muted)]",
};

export function InspectorClient({
  initialEvents,
  endpoints,
  initialSelectedId,
  initialEndpointFilter = "",
  initialStatusFilter = "",
}: InspectorClientProps) {
  const hasInitialFilter = Boolean(initialEndpointFilter || initialStatusFilter);
  const [events, setEvents] = useState<EventRecord[]>(initialEvents);
  const [endpointFilter, setEndpointFilter] = useState<string>(initialEndpointFilter);
  const [statusFilter, setStatusFilter] = useState<string>(initialStatusFilter);
  const [selectedId, setSelectedId] = useState<string>(
    initialSelectedId || (hasInitialFilter ? "" : initialEvents[0]?.id || "")
  );
  const [autoPoll, setAutoPoll] = useState<boolean>(true);
  const [replayingId, setReplayingId] = useState<string | null>(null);
  const [replayFeedback, setReplayFeedback] = useState<string | null>(null);
  const [showRawBody, setShowRawBody] = useState<boolean>(false);
  const [loadingEvents, setLoadingEvents] = useState<boolean>(hasInitialFilter);
  const [loadCounter, setLoadCounter] = useState<number>(0);
  const [loadFailed, setLoadFailed] = useState<boolean>(false);

  const fetchSeqRef = useRef<number>(0);
  const loadingEventsRef = useRef<boolean>(hasInitialFilter);
  const mountedRef = useRef<boolean>(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const fetchEvents = useCallback(
    async (
      endpointVal: string = endpointFilter,
      statusVal: string = statusFilter,
      showSkeleton: boolean = false
    ) => {
      const seq = ++fetchSeqRef.current;
      const startedAt = Date.now();

      if (showSkeleton) {
        loadingEventsRef.current = true;
        setLoadingEvents(true);
      }

      let nextEvents: EventRecord[] | null = null;
      try {
        const params = new URLSearchParams();
        params.set("limit", "60");
        if (endpointVal) params.set("endpointId", endpointVal);
        if (statusVal) params.set("status", statusVal);

        const res = await fetch(`/api/events?${params.toString()}`, {
          cache: "no-store",
        });
        if (res.ok) {
          const data = await res.json();
          nextEvents = data.events;
        }
      } catch {
        // Ignore transient fetch errors and let loading state clear cleanly.
      }

      if (showSkeleton) {
        const elapsed = Date.now() - startedAt;
        if (elapsed < 280) {
          await new Promise((resolve) => setTimeout(resolve, 280 - elapsed));
        }
      }

      if (!mountedRef.current || seq !== fetchSeqRef.current) return;

      if (nextEvents !== null) {
        setEvents(nextEvents);
        setLoadFailed(false);
        if (showSkeleton) {
          setLoadCounter((c) => c + 1);
        }
      } else {
        // Keep any stale list on screen, the empty state explains the failure.
        setLoadFailed(true);
      }

      if (showSkeleton) {
        loadingEventsRef.current = false;
        setLoadingEvents(false);
      }
    },
    [endpointFilter, statusFilter]
  );

  useEffect(() => {
    if (!autoPoll) return;
    const timer = setInterval(() => {
      if (loadingEventsRef.current) return;
      void fetchEvents(endpointFilter, statusFilter, false);
    }, 2000);
    return () => clearInterval(timer);
  }, [autoPoll, endpointFilter, fetchEvents, statusFilter]);

  useEffect(() => {
    if (!initialEndpointFilter && !initialStatusFilter) return;

    const seq = ++fetchSeqRef.current;
    const startedAt = Date.now();
    const params = new URLSearchParams();
    params.set("limit", "60");
    if (initialEndpointFilter) params.set("endpointId", initialEndpointFilter);
    if (initialStatusFilter) params.set("status", initialStatusFilter);

    let active = true;
    (async () => {
      let nextEvents: EventRecord[] | null = null;
      try {
        const res = await fetch(`/api/events?${params.toString()}`, {
          cache: "no-store",
        });
        if (res.ok) {
          const data = await res.json();
          nextEvents = data.events;
        }
      } catch {
        // Ignore transient fetch errors and let loading state clear cleanly.
      }

      const elapsed = Date.now() - startedAt;
      if (elapsed < 280) {
        await new Promise((resolve) => setTimeout(resolve, 280 - elapsed));
      }

      if (!active || !mountedRef.current || seq !== fetchSeqRef.current) return;

      if (nextEvents !== null) {
        setEvents(nextEvents);
        setLoadFailed(false);
        setLoadCounter((c) => c + 1);
      } else {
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
    } catch {
      setReplayFeedback("Network error while requesting replay.");
    } finally {
      setReplayingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
            Event Inspector
          </h1>
          <p className="mt-1 text-[13.5px] text-[var(--text-secondary)] max-w-[65ch]">
            Inspect raw inbound payloads, signature verification, headers, and outbound delivery attempts.
          </p>
        </div>
      </div>

      {/* Quiet filter toolbar with visible labels */}
      <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[var(--radius-panel)] px-4 py-3 flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap items-end gap-4">
          <div>
            <label
              htmlFor="inspector-endpoint-filter"
              className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1"
            >
              Endpoint
            </label>
            <select
              id="inspector-endpoint-filter"
              value={endpointFilter}
              onChange={(e) => {
                const next = e.target.value;
                setEndpointFilter(next);
                void fetchEvents(next, statusFilter, true);
              }}
              aria-label="Filter by endpoint"
              className="px-2.5 py-1.5 text-[12px] bg-[var(--bg-inset)] text-[var(--text-primary)] border border-[var(--border-hairline)] rounded-[var(--radius-control)]"
            >
              <option value="">All endpoints</option>
              {endpoints.map((ep) => (
                <option key={ep.id} value={ep.id}>
                  {ep.name} (/{ep.slug})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="inspector-status-filter"
              className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1"
            >
              Status
            </label>
            <select
              id="inspector-status-filter"
              value={statusFilter}
              onChange={(e) => {
                const next = e.target.value;
                setStatusFilter(next);
                void fetchEvents(endpointFilter, next, true);
              }}
              aria-label="Filter by status"
              className="px-2.5 py-1.5 text-[12px] bg-[var(--bg-inset)] text-[var(--text-primary)] border border-[var(--border-hairline)] rounded-[var(--radius-control)] font-mono"
            >
              <option value="">All statuses</option>
              <option value="DELIVERED">DELIVERED</option>
              <option value="RETRYING">RETRYING</option>
              <option value="QUEUED">QUEUED</option>
              <option value="PARTIAL">PARTIAL</option>
              <option value="FAILED">FAILED</option>
              <option value="FILTERED">FILTERED</option>
              <option value="REJECTED">REJECTED</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Switch
            checked={autoPoll}
            onChange={setAutoPoll}
            className="px-2.5 py-1.5 text-[12px] bg-[var(--bg-inset)] text-[var(--text-secondary)] border border-[var(--border-hairline)] rounded-[var(--radius-control)]"
            label={<span>Auto-poll (2s)</span>}
          />

          <button
            type="button"
            onClick={() => void fetchEvents(endpointFilter, statusFilter, true)}
            className="px-3 py-1.5 text-[12px] font-medium bg-[var(--bg-raised)] text-[var(--text-primary)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] rounded-[var(--radius-control)] cursor-pointer"
          >
            Refresh
          </button>
        </div>
      </div>

      {/* Master-detail split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <aside className="lg:col-span-4 bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[var(--radius-panel)] overflow-hidden">
          <div className="px-3.5 py-2.5 bg-[var(--bg-rail)] border-b border-[var(--border-hairline)] flex items-center justify-between text-[12px]">
            <span className="font-semibold text-[var(--text-primary)]">
              Event tape ({events.length})
            </span>
            <span className="text-[11px] text-[var(--text-muted)]">Newest first</span>
          </div>

          <div aria-busy={loadingEvents}>
            {loadingEvents ? (
              <div className="divide-y divide-[var(--border-hairline)]">
                <span className="sr-only" role="status">
                  Loading events
                </span>
                {Array.from({ length: 5 }, (_, idx) => (
                  <div key={idx} className="px-3.5 py-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="fr-skeleton h-3 w-36 rounded-[var(--radius-chip)]" />
                      <span className="fr-skeleton h-4 w-16 rounded-[var(--radius-chip)]" />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="fr-skeleton h-3 w-24 rounded-[var(--radius-chip)]" />
                      <span className="fr-skeleton h-3 w-14 rounded-[var(--radius-chip)]" />
                    </div>
                  </div>
                ))}
              </div>
            ) : events.length === 0 ? (
              <div
                key={loadCounter}
                className={`p-4 text-[13px] text-[var(--text-secondary)] space-y-3${
                  loadCounter > 0 ? " fr-handoff-in" : ""
                }`}
              >
                {loadFailed ? (
                  <>
                    <p>
                      Could not load events. Check your connection, then retry.
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        void fetchEvents(endpointFilter, statusFilter, true)
                      }
                      className="px-3 py-1.5 text-[12px] font-medium bg-[var(--bg-raised)] text-[var(--text-primary)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] rounded-[var(--radius-control)] cursor-pointer"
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
                      className="px-3 py-1.5 text-[12px] font-medium bg-[var(--bg-raised)] text-[var(--text-primary)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] rounded-[var(--radius-control)] cursor-pointer"
                    >
                      Clear filters
                    </button>
                  </>
                ) : (
                  <p>
                    No events yet. Send a sample webhook in{" "}
                    <Link
                      href="/test-sender"
                      className="text-[var(--accent)] hover:text-[var(--accent-hover)] hover:underline"
                    >
                      Test Sender
                    </Link>
                    .
                  </p>
                )}
              </div>
            ) : (
              <div
                key={loadCounter}
                className={`divide-y divide-[var(--border-hairline)] max-h-[760px] overflow-y-auto${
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
                      className={`w-full text-left flex items-stretch transition-colors cursor-pointer ${
                        isSelected
                          ? "bg-[var(--bg-raised)]"
                          : "hover:bg-[var(--bg-inset)]"
                      }`}
                    >
                      {/* Time rail column */}
                      <div className="w-[70px] shrink-0 px-2.5 py-2.5 border-r border-[var(--border-hairline)] flex flex-col justify-center">
                        <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                          {formatTimeHms(evt.receivedAt)}
                        </span>
                      </div>

                      <div className="flex-1 min-w-0 px-3 py-2.5 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`font-mono text-[12px] text-[var(--text-primary)] truncate ${
                              isSelected ? "font-semibold" : "font-normal"
                            }`}
                          >
                            {eventType ?? evt.id.slice(0, 14)}
                          </span>
                          <StatusBadge status={evt.status} code={latestCode} />
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-mono text-[var(--text-secondary)] truncate">
                            /{evt.endpoint.slug}
                          </span>
                          <span className="font-mono tabular-nums text-[var(--text-muted)] shrink-0">
                            {evt.deliveries.length} dest
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                          <span className="font-mono truncate">{evt.id.slice(0, 16)}</span>
                          <span className="shrink-0">
                            Sig: {evt.signatureStatus.toLowerCase()}
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </aside>

        <section className="lg:col-span-8 space-y-4">
          {!selectedEvent ? (
            <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[var(--radius-panel)] p-6 text-[13.5px] text-[var(--text-secondary)]">
              Select an event from the tape to inspect its payload, packet path, and delivery attempts.
            </div>
          ) : (
            <>
              {/* Event summary & packet path stepper */}
              <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[var(--radius-panel)] p-4 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-[15px] font-mono font-semibold text-[var(--text-primary)] break-all">
                        {selectedEvent.id}
                      </h2>
                      <StatusBadge status={selectedEvent.status} />
                      <StatusBadge status={selectedEvent.signatureStatus} />
                    </div>
                    <div className="mt-1 text-[12px] text-[var(--text-secondary)] font-mono break-all">
                      {selectedEvent.endpoint.name} (/api/ingest/{selectedEvent.endpoint.slug})
                    </div>
                  </div>
                  <div className="text-left sm:text-right text-[11px] font-mono text-[var(--text-muted)] space-y-0.5 break-all">
                    <div>Received: {new Date(selectedEvent.receivedAt).toISOString()}</div>
                    <div>Source IP: {selectedEvent.sourceIp || "unknown"}</div>
                    <div>Idempotency Key: {selectedEvent.idempotencyKey || "none"}</div>
                  </div>
                </div>

                {/* Packet path stepper: Receive -> Verify -> Route -> Retry -> Dead letter */}
                <div
                  aria-label="Packet delivery path"
                  className="bg-[var(--bg-inset)] border border-[var(--border-hairline)] rounded-[var(--radius-control)] p-3"
                >
                  <ol className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                    {buildPacketPath(selectedEvent).map((step, index, all) => (
                      <li
                        key={step.key}
                        className="relative flex flex-col gap-1 min-w-0"
                      >
                        <div className="flex items-center gap-2">
                          <span
                            aria-hidden="true"
                            className={`w-2 h-2 rounded-full shrink-0 ${STEP_TONE_DOT[step.tone]}`}
                          />
                          <span className="text-[12px] font-semibold text-[var(--text-primary)] truncate">
                            {step.label}
                          </span>
                          {index < all.length - 1 && (
                            <span
                              aria-hidden="true"
                              className="hidden sm:block flex-1 h-px bg-[var(--border-hairline)]"
                            />
                          )}
                        </div>
                        <span
                          className={`pl-4 text-[11px] font-mono ${STEP_TONE_TEXT[step.tone]}`}
                        >
                          {step.stateLabel}
                        </span>
                      </li>
                    ))}
                  </ol>
                </div>

                {replayFeedback && (
                  <div className="px-3 py-2 text-[12px] bg-[var(--status-delivered-bg)] text-[var(--status-delivered)] border border-[var(--status-delivered-border)] rounded-[var(--radius-control)]">
                    {replayFeedback}
                  </div>
                )}
              </div>

              {/* Delivery attempts timeline */}
              <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[var(--radius-panel)] overflow-hidden">
                <div className="px-4 py-2.5 bg-[var(--bg-rail)] border-b border-[var(--border-hairline)] flex items-center justify-between">
                  <h3 className="text-[12px] font-semibold text-[var(--text-primary)]">
                    Delivery attempts ({selectedEvent.deliveries.length})
                  </h3>
                </div>

                {selectedEvent.deliveries.length === 0 ? (
                  <div className="p-4 text-[13px] text-[var(--text-secondary)]">
                    {selectedEvent.status === "REJECTED"
                      ? "Event was rejected at ingest due to signature verification; no deliveries were queued."
                      : "No active destinations matched this event's filter rules."}
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--border-hairline)]">
                    {selectedEvent.deliveries.map((del) => {
                      const showNextAttempt =
                        del.status === "RETRYING" || del.status === "PENDING";
                      return (
                        <div key={del.id} className="p-4 space-y-3">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="min-w-0 space-y-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-[13px] font-semibold text-[var(--text-primary)]">
                                  {del.destination.name}
                                </span>
                                <StatusBadge
                                  status={del.status}
                                  code={del.lastStatusCode}
                                />
                                {del.destination.isSimulated && (
                                  <span className="px-1.5 py-0.5 text-[11px] font-medium bg-[var(--status-retrying-bg)] text-[var(--status-retrying)] border border-[var(--status-retrying-border)] rounded-[var(--radius-chip)]">
                                    Local sim
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] font-mono text-[var(--text-secondary)] break-all">
                                POST {del.destination.url}
                              </div>
                              <div className="text-[11px] font-mono text-[var(--text-muted)] break-all">
                                Idempotency: {del.idempotencyKey} · Attempts: {del.attemptCount}/{del.maxAttempts}
                                {del.replayCount > 0 ? ` · Replays: ${del.replayCount}` : ""}
                                {showNextAttempt
                                  ? ` · Next attempt: ${formatTimeHms(del.nextAttemptAt)}`
                                  : ""}
                              </div>
                            </div>

                            <div className="flex flex-col items-end gap-1 shrink-0">
                              <ProgressButton
                                type="button"
                                busy={replayingId === del.id}
                                busyLabel="Replaying..."
                                disabled={del.status === "PROCESSING"}
                                onClick={() => void handleReplay(del.id)}
                                className="px-3.5 py-1.5 text-[12px] font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] active:bg-[var(--accent-pressed)] text-[var(--text-on-accent)] rounded-[var(--radius-control)] shrink-0"
                              >
                                Replay Delivery
                              </ProgressButton>
                              {del.status === "PROCESSING" && (
                                <span className="text-[11px] text-[var(--text-muted)]">
                                  Delivery in progress, replay unlocks when it finishes.
                                </span>
                              )}
                            </div>
                          </div>

                          {del.lastError && del.status !== "DELIVERED" && (
                            <div className="px-3 py-2 text-[12px] font-mono bg-[var(--status-failed-bg)] text-[var(--status-failed)] border border-[var(--status-failed-border)] rounded-[var(--radius-control)]">
                              Last error: {del.lastError}
                            </div>
                          )}

                          {del.attempts.length > 0 && (
                            <div className="border border-[var(--border-hairline)] rounded-[var(--radius-control)] overflow-x-auto">
                              <table className="w-full text-left border-collapse text-[11px]">
                                <thead>
                                  <tr className="bg-[var(--bg-rail)] border-b border-[var(--border-hairline)] text-[11px] font-medium text-[var(--text-muted)]">
                                    <th className="py-1.5 px-2.5 font-medium text-right w-10">#</th>
                                    <th className="py-1.5 px-2.5 font-medium">Mode</th>
                                    <th className="py-1.5 px-2.5 font-medium">Status</th>
                                    <th className="py-1.5 px-2.5 font-medium text-right">Latency</th>
                                    <th className="py-1.5 px-2.5 font-medium text-right">Time</th>
                                    <th className="py-1.5 px-2.5 font-medium">Response / Error</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-[var(--border-hairline)] font-mono">
                                  {del.attempts.map((att) => (
                                    <tr
                                      key={att.id}
                                      className="odd:bg-transparent even:bg-[var(--bg-inset)]/60 hover:bg-[var(--bg-raised)]"
                                    >
                                      <td className="py-1.5 px-2.5 text-right tabular-nums text-[var(--text-primary)]">
                                        {att.attemptNumber}
                                      </td>
                                      <td className="py-1.5 px-2.5 text-[var(--text-secondary)]">
                                        {att.isReplay ? "Replay" : "Auto"}
                                      </td>
                                      <td
                                        className={`py-1.5 px-2.5 font-medium whitespace-nowrap ${
                                          att.success
                                            ? "text-[var(--status-delivered)]"
                                            : "text-[var(--status-failed)]"
                                        }`}
                                      >
                                        {formatHttpStatusWithWord(att.responseStatus)}
                                      </td>
                                      <td className="py-1.5 px-2.5 text-right tabular-nums text-[var(--text-secondary)]">
                                        {att.durationMs}ms
                                      </td>
                                      <td className="py-1.5 px-2.5 text-right tabular-nums text-[var(--text-muted)] whitespace-nowrap">
                                        {formatTimeHms(att.attemptedAt)}
                                      </td>
                                      <td className="py-1.5 px-2.5 text-[var(--text-secondary)] max-w-[340px] truncate">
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

              {/* Payload and headers in mono inset panels */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[var(--radius-panel)] overflow-hidden">
                  <div className="px-3.5 py-2 bg-[var(--bg-rail)] border-b border-[var(--border-hairline)] flex items-center justify-between gap-2">
                    <span className="text-[12px] font-semibold text-[var(--text-primary)]">
                      Inbound payload
                    </span>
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
                  <pre className="p-3.5 text-[11px] font-mono text-[var(--text-primary)] overflow-x-auto max-h-72 leading-relaxed bg-[var(--bg-inset)]">
                    {showRawBody
                      ? selectedEvent.rawBody
                      : prettyJson(selectedEvent.rawBody)}
                  </pre>
                </div>

                <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[var(--radius-panel)] overflow-hidden">
                  <div className="px-3.5 py-2 bg-[var(--bg-rail)] border-b border-[var(--border-hairline)]">
                    <span className="text-[12px] font-semibold text-[var(--text-primary)]">
                      Inbound headers
                    </span>
                  </div>
                  <div className="divide-y divide-[var(--border-hairline)] max-h-72 overflow-y-auto text-[11px] font-mono bg-[var(--bg-inset)]">
                    {parseHeaders(selectedEvent.headersJson).map(([key, val]) => (
                      <div
                        key={key}
                        className="px-3.5 py-2 grid grid-cols-12 gap-2 odd:bg-transparent even:bg-[var(--bg-surface)]/40"
                      >
                        <span className="col-span-5 text-[var(--text-secondary)] truncate" title={key}>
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
            </>
          )}
        </section>
      </div>
    </div>
  );
}
