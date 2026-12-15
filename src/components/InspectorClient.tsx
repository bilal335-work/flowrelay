"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { EndpointRecord, EventRecord } from "@/lib/types";
import { StatusBadge } from "./StatusBadge";

interface InspectorClientProps {
  initialEvents: EventRecord[];
  endpoints: EndpointRecord[];
  initialSelectedId?: string;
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
}: InspectorClientProps) {
  const [events, setEvents] = useState<EventRecord[]>(initialEvents);
  const [endpointFilter, setEndpointFilter] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [selectedId, setSelectedId] = useState<string>(
    initialSelectedId || initialEvents[0]?.id || ""
  );
  const [autoPoll, setAutoPoll] = useState<boolean>(true);
  const [replayingId, setReplayingId] = useState<string | null>(null);
  const [replayFeedback, setReplayFeedback] = useState<string | null>(null);
  const [showRawBody, setShowRawBody] = useState<boolean>(false);

  const fetchEvents = useCallback(
    async (endpointVal: string = endpointFilter, statusVal: string = statusFilter) => {
      const params = new URLSearchParams();
      params.set("limit", "60");
      if (endpointVal) params.set("endpointId", endpointVal);
      if (statusVal) params.set("status", statusVal);

      const res = await fetch(`/api/events?${params.toString()}`, { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setEvents(data.events);
    },
    [endpointFilter, statusFilter]
  );

  useEffect(() => {
    if (!autoPoll) return;
    const timer = setInterval(() => {
      void fetchEvents();
    }, 2000);
    return () => clearInterval(timer);
  }, [autoPoll, fetchEvents]);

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
      await fetchEvents();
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
          <h1 className="text-lg font-semibold tracking-tight text-[#16181d]">
            Event Inspector
          </h1>
          <p className="text-xs text-[#535865]">
            Inspect raw inbound payloads, signature verification, headers, and outbound delivery attempts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={endpointFilter}
            onChange={(e) => {
              const next = e.target.value;
              setEndpointFilter(next);
              void fetchEvents(next, statusFilter);
            }}
            aria-label="Filter by endpoint"
            className="px-2.5 py-1.5 text-xs bg-[#ffffff] border border-[#dcdcd6] rounded-[3px]"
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
              void fetchEvents(endpointFilter, next);
            }}
            aria-label="Filter by status"
            className="px-2.5 py-1.5 text-xs bg-[#ffffff] border border-[#dcdcd6] rounded-[3px] font-mono"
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

          <label className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs bg-[#ffffff] border border-[#dcdcd6] rounded-[3px] cursor-pointer">
            <input
              type="checkbox"
              checked={autoPoll}
              onChange={(e) => setAutoPoll(e.target.checked)}
              className="accent-[#0f766e]"
            />
            <span>Auto-poll (2s)</span>
          </label>

          <button
            type="button"
            onClick={() => void fetchEvents()}
            className="px-2.5 py-1.5 text-xs font-medium bg-[#ffffff] border border-[#dcdcd6] hover:border-[#c4c4bc] rounded-[3px] cursor-pointer"
          >
            Refresh
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <aside className="lg:col-span-4 bg-[#ffffff] border border-[#dcdcd6] rounded-[4px] overflow-hidden">
          <div className="px-3.5 py-2 bg-[#f9f9f6] border-b border-[#dcdcd6] flex items-center justify-between text-[11px] font-mono text-[#535865]">
            <span>EVENTS ({events.length})</span>
            <span>NEWEST FIRST</span>
          </div>
          {events.length === 0 ? (
            <div className="p-4 text-xs text-[#535865]">
              No matching events found. Try clearing filters or sending a webhook in{" "}
              <Link href="/test-sender" className="text-[#0f766e] hover:underline">
                Test Sender
              </Link>
              .
            </div>
          ) : (
            <div className="divide-y divide-[#ecece6] max-h-[720px] overflow-y-auto">
              {events.map((evt) => {
                const isSelected = selectedEvent?.id === evt.id;
                return (
                  <button
                    key={evt.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(evt.id);
                      setReplayFeedback(null);
                    }}
                    className={`w-full text-left px-3.5 py-2.5 transition-colors cursor-pointer ${
                      isSelected ? "bg-[#f0fdfa] border-l-2 border-l-[#0f766e]" : "hover:bg-[#f9f9f6]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-medium text-[#16181d] truncate">
                        {evt.id}
                      </span>
                      <StatusBadge status={evt.status} />
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-[#535865]">
                      <span className="font-mono truncate">/{evt.endpoint.slug}</span>
                      <span className="font-mono text-[#707684] shrink-0">
                        {new Date(evt.receivedAt).toLocaleTimeString([], {
                          hour12: false,
                          hour: "2-digit",
                          minute: "2-digit",
                          second: "2-digit",
                        })}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px]">
                      <span className="text-[#707684]">
                        Sig: <span className="font-mono">{evt.signatureStatus}</span>
                      </span>
                      <span className="font-mono text-[#535865]">
                        {evt.deliveries.length} dest
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </aside>

        <section className="lg:col-span-8 space-y-4">
          {!selectedEvent ? (
            <div className="bg-[#ffffff] border border-[#dcdcd6] rounded-[4px] p-6 text-xs text-[#535865]">
              Select an event from the list to inspect its payload and delivery attempts.
            </div>
          ) : (
            <>
              <div className="bg-[#ffffff] border border-[#dcdcd6] rounded-[4px] p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-sm font-mono font-semibold text-[#16181d]">
                        {selectedEvent.id}
                      </h2>
                      <StatusBadge status={selectedEvent.status} />
                      <StatusBadge status={selectedEvent.signatureStatus} />
                    </div>
                    <div className="mt-1 text-xs text-[#535865] font-mono">
                      Endpoint: {selectedEvent.endpoint.name} (/api/ingest/{selectedEvent.endpoint.slug})
                    </div>
                  </div>
                  <div className="text-right text-[11px] font-mono text-[#535865]">
                    <div>Received: {new Date(selectedEvent.receivedAt).toISOString()}</div>
                    <div>Source IP: {selectedEvent.sourceIp || "unknown"}</div>
                    <div>Idempotency Key: {selectedEvent.idempotencyKey || "none"}</div>
                  </div>
                </div>

                {replayFeedback && (
                  <div className="px-3 py-2 text-xs bg-[#f0fdf4] text-[#166534] border border-[#bbf7d0] rounded-[3px]">
                    {replayFeedback}
                  </div>
                )}
              </div>

              <div className="bg-[#ffffff] border border-[#dcdcd6] rounded-[4px] overflow-hidden">
                <div className="px-4 py-2 bg-[#f9f9f6] border-b border-[#dcdcd6] flex items-center justify-between">
                  <span className="text-[11px] font-mono font-semibold uppercase text-[#16181d]">
                    Delivery Attempts &amp; Timing ({selectedEvent.deliveries.length})
                  </span>
                </div>

                {selectedEvent.deliveries.length === 0 ? (
                  <div className="p-4 text-xs text-[#535865]">
                    {selectedEvent.status === "REJECTED"
                      ? "Event was rejected at ingest due to signature verification; no deliveries were queued."
                      : "No active destinations matched this event's filter rules."}
                  </div>
                ) : (
                  <div className="divide-y divide-[#dcdcd6]">
                    {selectedEvent.deliveries.map((del) => (
                      <div key={del.id} className="p-4 space-y-3">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-semibold text-[#16181d]">
                                {del.destination.name}
                              </span>
                              <StatusBadge status={del.status} />
                              {del.destination.isSimulated && (
                                <span className="px-1.5 py-0.5 text-[10px] font-mono bg-[#fffbeb] text-[#92400e] border border-[#fde68a] rounded-[3px]">
                                  LOCAL SIM
                                </span>
                              )}
                            </div>
                            <div className="mt-1 text-[11px] font-mono text-[#535865] break-all">
                              POST {del.destination.url}
                            </div>
                            <div className="mt-1 text-[11px] font-mono text-[#707684]">
                              Idempotency Key: {del.idempotencyKey} · Attempts: {del.attemptCount}/{del.maxAttempts}
                              {del.replayCount > 0 ? ` · Replays: ${del.replayCount}` : ""}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => void handleReplay(del.id)}
                            disabled={replayingId === del.id || del.status === "PROCESSING"}
                            className="px-3 py-1.5 text-xs font-medium bg-[#16181d] hover:bg-[#2a2e37] text-[#ffffff] rounded-[3px] cursor-pointer disabled:opacity-50 shrink-0"
                          >
                            {replayingId === del.id ? "Replaying..." : "Replay Delivery"}
                          </button>
                        </div>

                        {del.lastError && del.status !== "DELIVERED" && (
                          <div className="px-3 py-1.5 text-xs font-mono bg-[#fef2f2] text-[#991b1b] border border-[#fecaca] rounded-[3px]">
                            Last error: {del.lastError}
                          </div>
                        )}

                        {del.attempts.length > 0 && (
                          <div className="border border-[#dcdcd6] rounded-[3px] overflow-x-auto">
                            <table className="w-full text-left border-collapse text-[11px]">
                              <thead>
                                <tr className="bg-[#f9f9f6] border-b border-[#dcdcd6] font-mono text-[#707684]">
                                  <th className="py-1.5 px-2.5 font-medium">#</th>
                                  <th className="py-1.5 px-2.5 font-medium">Mode</th>
                                  <th className="py-1.5 px-2.5 font-medium">HTTP</th>
                                  <th className="py-1.5 px-2.5 font-medium">Latency</th>
                                  <th className="py-1.5 px-2.5 font-medium">Time</th>
                                  <th className="py-1.5 px-2.5 font-medium">Response / Error</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-[#ecece6] font-mono">
                                {del.attempts.map((att) => (
                                  <tr key={att.id}>
                                    <td className="py-1.5 px-2.5 text-[#16181d]">
                                      {att.attemptNumber}
                                    </td>
                                    <td className="py-1.5 px-2.5 text-[#535865]">
                                      {att.isReplay ? "REPLAY" : "AUTO"}
                                    </td>
                                    <td
                                      className={`py-1.5 px-2.5 font-semibold ${
                                        att.success ? "text-[#166534]" : "text-[#991b1b]"
                                      }`}
                                    >
                                      {att.responseStatus ?? "ERR"}
                                    </td>
                                    <td className="py-1.5 px-2.5 text-[#535865]">
                                      {att.durationMs}ms
                                    </td>
                                    <td className="py-1.5 px-2.5 text-[#707684] whitespace-nowrap">
                                      {new Date(att.attemptedAt).toLocaleTimeString([], {
                                        hour12: false,
                                        hour: "2-digit",
                                        minute: "2-digit",
                                        second: "2-digit",
                                      })}
                                    </td>
                                    <td className="py-1.5 px-2.5 text-[#4e5461] max-w-[340px] truncate">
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
                <div className="bg-[#ffffff] border border-[#dcdcd6] rounded-[4px] overflow-hidden">
                  <div className="px-3.5 py-2 bg-[#f9f9f6] border-b border-[#dcdcd6] flex items-center justify-between">
                    <span className="text-[11px] font-mono font-semibold uppercase text-[#16181d]">
                      Inbound Payload
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowRawBody((v) => !v)}
                      className="text-[11px] font-mono text-[#0f766e] hover:underline cursor-pointer"
                    >
                      {showRawBody ? "Formatted" : "Raw"}
                    </button>
                  </div>
                  <pre className="p-3.5 text-[11px] font-mono text-[#16181d] overflow-x-auto max-h-72 leading-relaxed bg-[#ffffff]">
                    {showRawBody
                      ? selectedEvent.rawBody
                      : prettyJson(selectedEvent.rawBody)}
                  </pre>
                </div>

                <div className="bg-[#ffffff] border border-[#dcdcd6] rounded-[4px] overflow-hidden">
                  <div className="px-3.5 py-2 bg-[#f9f9f6] border-b border-[#dcdcd6]">
                    <span className="text-[11px] font-mono font-semibold uppercase text-[#16181d]">
                      Inbound Headers
                    </span>
                  </div>
                  <div className="divide-y divide-[#ecece6] max-h-72 overflow-y-auto text-[11px] font-mono">
                    {parseHeaders(selectedEvent.headersJson).map(([key, val]) => (
                      <div key={key} className="px-3.5 py-1.5 grid grid-cols-12 gap-2">
                        <span className="col-span-5 text-[#535865] truncate" title={key}>
                          {key}
                        </span>
                        <span className="col-span-7 text-[#16181d] break-all">{val}</span>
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
