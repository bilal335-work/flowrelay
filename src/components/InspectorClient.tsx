"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { EndpointRecord, EventRecord } from "@/lib/types";
import { ProgressButton } from "./controls/ProgressButton";
import { SegmentedControl } from "./controls/SegmentedControl";
import { Switch } from "./controls/Switch";
import { StatusBadge } from "./StatusBadge";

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
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-[#e8eae4]">
            Event Inspector
          </h1>
          <p className="text-xs text-[#9aa294] max-w-[65ch]">
            Inspect raw inbound payloads, signature verification, headers, and outbound delivery attempts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={endpointFilter}
            onChange={(e) => {
              const next = e.target.value;
              setEndpointFilter(next);
              void fetchEvents(next, statusFilter, true);
            }}
            aria-label="Filter by endpoint"
            className="px-2.5 py-1.5 text-xs bg-[#0d0f0d] text-[#e8eae4] border border-[#262b26] focus:border-[#b7e04a] focus:outline-none rounded-[3px]"
          >
            <option value="">All endpoints</option>
            {endpoints.map((ep) => (
              <option key={ep.id} value={ep.id}>
                {ep.name} (/{ep.slug})
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              const next = e.target.value;
              setStatusFilter(next);
              void fetchEvents(endpointFilter, next, true);
            }}
            aria-label="Filter by status"
            className="px-2.5 py-1.5 text-xs bg-[#0d0f0d] text-[#e8eae4] border border-[#262b26] focus:border-[#b7e04a] focus:outline-none rounded-[3px] font-mono"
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

          <Switch
            checked={autoPoll}
            onChange={setAutoPoll}
            className="px-2.5 py-1.5 text-xs bg-[#111411] text-[#a7ada3] border border-[#262b26] rounded-[3px]"
            label={<span>Auto-poll (2s)</span>}
          />

          <button
            type="button"
            onClick={() => void fetchEvents(endpointFilter, statusFilter, true)}
            className="px-2.5 py-1.5 text-xs font-mono bg-[#111411] text-[#e8eae4] border border-[#262b26] hover:border-[#3a403a] rounded-[3px] cursor-pointer"
          >
            Refresh
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <aside className="lg:col-span-4 bg-[#111411] border border-[#262b26] rounded-[4px] overflow-hidden">
          <div className="px-3.5 py-2 bg-[#151815] border-b border-[#262b26] flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-[#9aa294]">
            <span>EVENTS ({events.length})</span>
            <span>NEWEST FIRST</span>
          </div>
          <div aria-busy={loadingEvents}>
            {loadingEvents ? (
              <div className="divide-y divide-[#1d211d]">
                <span className="sr-only" role="status">
                  Loading events
                </span>
                {Array.from({ length: 5 }, (_, idx) => (
                  <div key={idx} className="px-3.5 py-2.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="fr-skeleton h-3 w-36 rounded-[2px]" />
                      <span className="fr-skeleton h-4 w-16 rounded-[2px]" />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="fr-skeleton h-3 w-24 rounded-[2px]" />
                      <span className="fr-skeleton h-3 w-14 rounded-[2px]" />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="fr-skeleton h-3 w-20 rounded-[2px]" />
                      <span className="fr-skeleton h-3 w-12 rounded-[2px]" />
                    </div>
                  </div>
                ))}
              </div>
            ) : events.length === 0 ? (
              <div
                key={loadCounter}
                className={`p-4 text-xs text-[#9aa294] space-y-2.5${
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
                      className="px-2.5 py-1 text-xs font-mono bg-[#151815] text-[#e8eae4] border border-[#262b26] hover:border-[#3a403a] rounded-[3px] cursor-pointer"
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
                      className="px-2.5 py-1 text-xs font-mono bg-[#151815] text-[#e8eae4] border border-[#262b26] hover:border-[#3a403a] rounded-[3px] cursor-pointer"
                    >
                      Clear filters
                    </button>
                  </>
                ) : (
                  <p>
                    No events yet. Send a sample webhook in{" "}
                    <Link
                      href="/test-sender"
                      className="text-[#b7e04a] hover:text-[#c9ec6d] hover:underline"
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
                className={`divide-y divide-[#1d211d] max-h-[720px] overflow-y-auto${
                  loadCounter > 0 ? " fr-handoff-in" : ""
                }`}
              >
                {events.map((evt) => {
                  const isSelected = selectedEvent?.id === evt.id;
                  return (
                    <button
                      key={evt.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => {
                        setSelectedId(evt.id);
                        setReplayFeedback(null);
                      }}
                      className={`w-full text-left px-3.5 py-2.5 transition-colors cursor-pointer ${
                        isSelected ? "bg-[#12241c] border-l-2 border-l-[#b7e04a]" : "hover:bg-[#151815]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`font-mono text-[11px] text-[#e8eae4] truncate ${
                            isSelected ? "font-semibold" : "font-medium"
                          }`}
                        >
                          {evt.id}
                        </span>
                        <StatusBadge status={evt.status} />
                      </div>
                      <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-[#9aa294]">
                        <span className="font-mono truncate">/{evt.endpoint.slug}</span>
                        <span className="font-mono tabular-nums text-[#7c8378] shrink-0">
                          {new Date(evt.receivedAt).toLocaleTimeString([], {
                            hour12: false,
                            hour: "2-digit",
                            minute: "2-digit",
                            second: "2-digit",
                          })}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center justify-between text-[11px]">
                        <span className="text-[#7c8378]">
                          Sig: <span className="font-mono">{evt.signatureStatus}</span>
                        </span>
                        <span className="font-mono text-[#9aa294]">
                          {evt.deliveries.length} dest
                        </span>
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
            <div className="bg-[#111411] border border-[#262b26] rounded-[4px] p-6 text-xs text-[#9aa294]">
              Select an event from the list to inspect its payload and delivery attempts.
            </div>
          ) : (
            <>
              <div className="bg-[#111411] border border-[#262b26] rounded-[4px] p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-sm font-mono font-semibold text-[#e8eae4] break-all">
                        {selectedEvent.id}
                      </h2>
                      <StatusBadge status={selectedEvent.status} />
                      <StatusBadge status={selectedEvent.signatureStatus} />
                    </div>
                    <div className="mt-1 text-xs text-[#9aa294] font-mono break-all">
                      Endpoint: {selectedEvent.endpoint.name} (/api/ingest/{selectedEvent.endpoint.slug})
                    </div>
                  </div>
                  <div className="text-left sm:text-right text-[11px] font-mono text-[#9aa294] break-all">
                    <div>Received: {new Date(selectedEvent.receivedAt).toISOString()}</div>
                    <div>Source IP: {selectedEvent.sourceIp || "unknown"}</div>
                    <div>Idempotency Key: {selectedEvent.idempotencyKey || "none"}</div>
                  </div>
                </div>

                {replayFeedback && (
                  <div className="px-3 py-2 text-xs bg-[#10241a] text-[#4ade80] border border-[#1f4d2e] rounded-[3px]">
                    {replayFeedback}
                  </div>
                )}
              </div>

              <div className="bg-[#111411] border border-[#262b26] rounded-[4px] overflow-hidden">
                <div className="px-4 py-2 bg-[#151815] border-b border-[#262b26] flex items-center justify-between">
                  <span className="text-[10px] font-mono font-semibold uppercase tracking-wider text-[#e8eae4]">
                    Delivery Attempts &amp; Timing ({selectedEvent.deliveries.length})
                  </span>
                </div>

                {selectedEvent.deliveries.length === 0 ? (
                  <div className="p-4 text-xs text-[#9aa294]">
                    {selectedEvent.status === "REJECTED"
                      ? "Event was rejected at ingest due to signature verification; no deliveries were queued."
                      : "No active destinations matched this event's filter rules."}
                  </div>
                ) : (
                  <div className="divide-y divide-[#262b26]">
                    {selectedEvent.deliveries.map((del) => (
                      <div key={del.id} className="p-4 space-y-3">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-semibold text-[#e8eae4]">
                                {del.destination.name}
                              </span>
                              <StatusBadge status={del.status} />
                              {del.destination.isSimulated && (
                                <span className="px-1.5 py-0.5 text-[10px] font-mono bg-[#2a2110] text-[#fbbf24] border border-[#57451a] rounded-[2px]">
                                  LOCAL SIM
                                </span>
                              )}
                            </div>
                            <div className="mt-1 text-[11px] font-mono text-[#9aa294] break-all">
                              POST {del.destination.url}
                            </div>
                            <div className="mt-1 text-[11px] font-mono text-[#7c8378] break-all">
                              Idempotency Key: {del.idempotencyKey} · Attempts: {del.attemptCount}/{del.maxAttempts}
                              {del.replayCount > 0 ? ` · Replays: ${del.replayCount}` : ""}
                            </div>
                          </div>

                          <div className="flex flex-col items-end gap-1 shrink-0">
                            <ProgressButton
                              type="button"
                              busy={replayingId === del.id}
                              busyLabel="Replaying..."
                              disabled={del.status === "PROCESSING"}
                              onClick={() => void handleReplay(del.id)}
                              className="px-3 py-1.5 text-xs font-medium bg-[#e8eae4] hover:bg-[#d5d8d0] text-[#0a0c0a] rounded-[3px] shrink-0"
                            >
                              Replay Delivery
                            </ProgressButton>
                            {del.status === "PROCESSING" && (
                              <span className="text-[11px] text-[#9aa294]">
                                Delivery in progress, replay unlocks when it finishes.
                              </span>
                            )}
                          </div>
                        </div>

                        {del.lastError && del.status !== "DELIVERED" && (
                          <div className="px-3 py-1.5 text-xs font-mono bg-[#2b1414] text-[#f87171] border border-[#5c2424] rounded-[3px]">
                            Last error: {del.lastError}
                          </div>
                        )}

                        {del.attempts.length > 0 && (
                          <div className="border border-[#262b26] rounded-[3px] overflow-x-auto">
                            <table className="w-full text-left border-collapse text-[11px]">
                              <thead>
                                <tr className="bg-[#151815] border-b border-[#262b26] font-mono text-[10px] uppercase tracking-wider text-[#7c8378]">
                                  <th className="py-1.5 px-2.5 font-medium">#</th>
                                  <th className="py-1.5 px-2.5 font-medium">Mode</th>
                                  <th className="py-1.5 px-2.5 font-medium">HTTP</th>
                                  <th className="py-1.5 px-2.5 font-medium">Latency</th>
                                  <th className="py-1.5 px-2.5 font-medium">Time</th>
                                  <th className="py-1.5 px-2.5 font-medium">Response / Error</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-[#1d211d] font-mono">
                                {del.attempts.map((att) => (
                                  <tr key={att.id} className="hover:bg-[#151815]">
                                    <td className="py-1.5 px-2.5 text-[#e8eae4]">
                                      {att.attemptNumber}
                                    </td>
                                    <td className="py-1.5 px-2.5 text-[#9aa294]">
                                      {att.isReplay ? "REPLAY" : "AUTO"}
                                    </td>
                                    <td
                                      className={`py-1.5 px-2.5 font-semibold ${
                                        att.success ? "text-[#4ade80]" : "text-[#f87171]"
                                      }`}
                                    >
                                      {att.responseStatus ?? "ERR"}
                                    </td>
                                    <td className="py-1.5 px-2.5 tabular-nums text-[#9aa294]">
                                      {att.durationMs}ms
                                    </td>
                                    <td className="py-1.5 px-2.5 tabular-nums text-[#7c8378] whitespace-nowrap">
                                      {new Date(att.attemptedAt).toLocaleTimeString([], {
                                        hour12: false,
                                        hour: "2-digit",
                                        minute: "2-digit",
                                        second: "2-digit",
                                      })}
                                    </td>
                                    <td className="py-1.5 px-2.5 text-[#a7ada3] max-w-[340px] truncate">
                                      {att.responseBodySnippet || att.errorMessage || "-"}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-[#111411] border border-[#262b26] rounded-[4px] overflow-hidden">
                  <div className="px-3.5 py-2 bg-[#151815] border-b border-[#262b26] flex items-center justify-between">
                    <span className="text-[10px] font-mono font-semibold uppercase tracking-wider text-[#e8eae4]">
                      Inbound Payload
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
                  <pre className="p-3.5 text-[11px] font-mono text-[#e8eae4] overflow-x-auto max-h-72 leading-relaxed bg-[#0d0f0d]">
                    {showRawBody
                      ? selectedEvent.rawBody
                      : prettyJson(selectedEvent.rawBody)}
                  </pre>
                </div>

                <div className="bg-[#111411] border border-[#262b26] rounded-[4px] overflow-hidden">
                  <div className="px-3.5 py-2 bg-[#151815] border-b border-[#262b26]">
                    <span className="text-[10px] font-mono font-semibold uppercase tracking-wider text-[#e8eae4]">
                      Inbound Headers
                    </span>
                  </div>
                  <div className="divide-y divide-[#1d211d] max-h-72 overflow-y-auto text-[11px] font-mono">
                    {parseHeaders(selectedEvent.headersJson).map(([key, val]) => (
                      <div key={key} className="px-3.5 py-1.5 grid grid-cols-12 gap-2">
                        <span className="col-span-5 text-[#9aa294] truncate" title={key}>
                          {key}
                        </span>
                        <span className="col-span-7 text-[#e8eae4] break-all">{val}</span>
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
