"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { DashboardStats, EndpointRecord, EventRecord } from "@/lib/types";
import { ProgressButton } from "./controls/ProgressButton";
import { StatusBadge } from "./StatusBadge";
import {
  extractEventType,
  formatHttpStatusWithWord,
  formatTimeHms,
} from "./statusHelpers";

function subscribeHourlyTick(onStoreChange: () => void): () => void {
  const timer = setInterval(onStoreChange, 60000);
  return () => clearInterval(timer);
}

function getClientHourSnapshot(): number {
  return Math.floor(Date.now() / 3600000) * 3600000;
}

function getServerHourSnapshot(): number | null {
  return null;
}

interface DashboardClientProps {
  initialStats: DashboardStats;
  initialEvents: EventRecord[];
  initialEndpoints: EndpointRecord[];
}

const QUICK_PRESETS = [
  {
    id: "standard-order",
    label: "Order Placed (Triggers 503 -> 200 Retry Sim)",
    payload: JSON.stringify(
      {
        event: "order.placed",
        priority: "standard",
        order: {
          id: "NF-4095",
          total_cents: 128400,
          items: [{ sku: "WALNUT-PANEL-72", qty: 6 }],
        },
        customer: {
          company: "Alder Creek Joinery (Fictional)",
          email: "orders@aldercreek-demo.example",
        },
      },
      null,
      2
    ),
  },
  {
    id: "rush-order",
    label: "Rush Order (Triggers Dead Letter Sim on Legacy ERP)",
    payload: JSON.stringify(
      {
        event: "order.placed",
        priority: "rush",
        order: {
          id: "NF-4096",
          total_cents: 215000,
          items: [{ sku: "ASH-BEAM-120", qty: 4 }],
        },
        customer: {
          company: "Birchwood Trim Co. (Fictional)",
          email: "rush@birchwood-demo.example",
        },
      },
      null,
      2
    ),
  },
  {
    id: "filtered-draft",
    label: "Draft Quote (Filtered by Destination Rules)",
    payload: JSON.stringify(
      {
        event: "order.draft_saved",
        priority: "standard",
        quote: { id: "QT-940", total_cents: 38900 },
      },
      null,
      2
    ),
  },
];

function getLatestEventHttpCode(evt: EventRecord): number | null {
  if (evt.status === "REJECTED") return 401;
  for (const del of evt.deliveries) {
    if (del.lastStatusCode !== null) return del.lastStatusCode;
  }
  return null;
}

export function DashboardClient({
  initialStats,
  initialEvents,
  initialEndpoints,
}: DashboardClientProps) {
  const [stats, setStats] = useState<DashboardStats>(initialStats);
  const [events, setEvents] = useState<EventRecord[]>(initialEvents);
  const [endpoints] = useState<EndpointRecord[]>(initialEndpoints);

  const [selectedEndpointId, setSelectedEndpointId] = useState<string>(
    initialEndpoints[0]?.id ?? ""
  );
  const [presetId, setPresetId] = useState<string>(QUICK_PRESETS[0].id);
  const [sending, setSending] = useState(false);
  const [sendStatus, setSendStatus] = useState<{
    eventId?: string;
    message: string;
    httpStatus: number;
  } | null>(null);
  const nowHourMs = useSyncExternalStore(
    subscribeHourlyTick,
    getClientHourSnapshot,
    getServerHourSnapshot
  );

  const hourlyTicks = useMemo(() => {
    if (nowHourMs === null) {
      return Array.from({ length: 24 }, (_, idx) => ({
        idx,
        state: "idle" as const,
        label: "Loading...",
      }));
    }

    const latestEventMs = events.reduce((max, evt) => {
      const ts = new Date(evt.receivedAt).getTime();
      return Number.isNaN(ts) ? max : Math.max(max, ts);
    }, 0);
    const latestHourMs = Math.floor(latestEventMs / 3600000) * 3600000;
    const endHourMs =
      latestHourMs >= nowHourMs - 23 * 3600000 ? nowHourMs : latestHourMs;
    const startHourMs = endHourMs - 23 * 3600000;
    const buckets = Array.from({ length: 24 }, (_, idx) => ({
      hourMs: startHourMs + idx * 3600000,
      okCount: 0,
      failCount: 0,
      pendingCount: 0,
    }));

    for (const evt of events) {
      const ts = new Date(evt.receivedAt).getTime();
      if (Number.isNaN(ts)) continue;
      const evtHourMs = Math.floor(ts / 3600000) * 3600000;
      const idx = Math.round((evtHourMs - startHourMs) / 3600000);
      if (idx < 0 || idx >= 24) continue;

      const hasFailure =
        evt.status === "FAILED" ||
        evt.status === "PARTIAL" ||
        evt.status === "REJECTED" ||
        evt.deliveries.some(
          (d) => d.status === "FAILED" || d.status === "DEAD_LETTER"
        );
      const hasSuccess =
        evt.status === "DELIVERED" ||
        evt.deliveries.some((d) => d.status === "DELIVERED");

      if (hasFailure) {
        buckets[idx].failCount += 1;
      } else if (hasSuccess) {
        buckets[idx].okCount += 1;
      } else {
        buckets[idx].pendingCount += 1;
      }
    }

    return buckets.map((bucket, idx) => {
      const hourLabel = new Date(bucket.hourMs).toLocaleTimeString([], {
        hour12: false,
        hour: "2-digit",
        minute: "2-digit",
      });
      if (bucket.failCount > 0) {
        return {
          idx,
          state: "fail" as const,
          label: `${hourLabel}: ${bucket.failCount} failed, ${bucket.okCount} delivered`,
        };
      }
      if (bucket.okCount > 0) {
        return {
          idx,
          state: "ok" as const,
          label: `${hourLabel}: ${bucket.okCount} delivered`,
        };
      }
      if (bucket.pendingCount > 0) {
        return {
          idx,
          state: "pending" as const,
          label: `${hourLabel}: ${bucket.pendingCount} queued or filtered`,
        };
      }
      return {
        idx,
        state: "idle" as const,
        label: `${hourLabel}: no traffic`,
      };
    });
  }, [events, nowHourMs]);

  const refreshData = useCallback(async () => {
    try {
      const res = await fetch("/api/events?limit=12", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setEvents(data.events);
      setStats(data.stats);
    } catch {
      // Ignore transient poll errors
    }
  }, []);

  useEffect(() => {
    const hasActive = events.some(
      (e) => e.status === "QUEUED" || e.status === "RETRYING"
    );
    if (!hasActive && !sendStatus?.eventId) return;
    const timer = setInterval(() => {
      void refreshData();
    }, 1200);
    return () => clearInterval(timer);
  }, [events, refreshData, sendStatus?.eventId]);

  async function handleQuickSend() {
    if (!selectedEndpointId) return;
    setSending(true);
    setSendStatus(null);
    const preset = QUICK_PRESETS.find((p) => p.id === presetId) ?? QUICK_PRESETS[0];

    try {
      const res = await fetch("/api/test-sender", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          endpointId: selectedEndpointId,
          payload: preset.payload,
          signatureMode: "valid",
        }),
      });
      const data = await res.json();
      setSendStatus({
        eventId: data.eventId,
        message: data.message || data.error || "Request completed.",
        httpStatus: data.httpStatus ?? res.status,
      });
      await refreshData();
    } catch {
      setSendStatus({
        message: "Failed to reach test sender endpoint.",
        httpStatus: 500,
      });
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
            Operations Console
          </h1>
          <p className="mt-1 text-[13.5px] text-[var(--text-secondary)] max-w-[65ch]">
            Live webhook tape, delivery trace, and endpoint routing backed by SQLite.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void refreshData()}
            className="px-3 py-1.5 text-[12px] font-medium bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-raised)] rounded-[var(--radius-control)] cursor-pointer"
          >
            Refresh
          </button>
          <Link
            href="/test-sender"
            className="px-3 py-1.5 text-[12px] font-medium bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-raised)] rounded-[var(--radius-control)]"
          >
            Open Test Sender
          </Link>
        </div>
      </div>

      {/* Hairline stat strip (one large hero figure) + 24h signal trace */}
      <section
        aria-label="Workspace signal summary"
        className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[var(--radius-panel)] overflow-hidden"
      >
        <div className="grid grid-cols-2 lg:grid-cols-4 [&>*:nth-child(odd)]:border-r [&>*:nth-child(odd)]:border-[var(--border-hairline)] [&>*:nth-child(n+3)]:border-t [&>*:nth-child(n+3)]:border-[var(--border-hairline)] lg:[&>*]:border-t-0 lg:[&>*:not(:last-child)]:border-r lg:[&>*]:border-[var(--border-hairline)]">
          <div className="px-4 py-3 flex items-baseline justify-between gap-2">
            <span className="text-[12px] font-medium text-[var(--text-secondary)]">
              Received events
            </span>
            <span className="text-[28px] leading-none font-mono font-semibold tabular-nums text-[var(--text-primary)]">
              {stats.received}
            </span>
          </div>
          <div className="px-4 py-3 flex items-baseline justify-between gap-2">
            <span className="text-[12px] font-medium text-[var(--text-secondary)]">
              Delivered
            </span>
            <span className="text-[18px] leading-none font-mono font-semibold tabular-nums text-[var(--status-delivered)]">
              {stats.delivered}
            </span>
          </div>
          <div className="px-4 py-3 flex items-baseline justify-between gap-2">
            <span className="text-[12px] font-medium text-[var(--text-secondary)]">
              Retrying / queued
            </span>
            <span className="text-[18px] leading-none font-mono font-semibold tabular-nums text-[var(--status-retrying)]">
              {stats.retrying}
            </span>
          </div>
          <div className="px-4 py-3 flex items-baseline justify-between gap-2">
            <span className="text-[12px] font-medium text-[var(--text-secondary)]">
              Failed / dead
            </span>
            <div className="flex items-baseline gap-2">
              <span className="text-[18px] leading-none font-mono font-semibold tabular-nums text-[var(--status-failed)]">
                {stats.failed}
              </span>
              <span className="text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                ({stats.deadLetterCount} dead)
              </span>
            </div>
          </div>
        </div>

        {/* Signal trace baseline */}
        <div className="border-t border-[var(--border-hairline)] bg-[var(--bg-inset)] px-4 py-2.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4 text-[11px] text-[var(--text-secondary)]">
            <span className="font-semibold text-[var(--text-primary)]">
              24-hour delivery signal trace
            </span>
            <span className="inline-flex items-center gap-3 text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--status-delivered)] inline-block" />
                Delivered
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--status-retrying)] inline-block" />
                Retrying
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--status-failed)] inline-block" />
                Failed
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--border-strong)] inline-block" />
                Idle
              </span>
            </span>
          </div>

          <div
            className="flex items-end gap-1 pb-0.5 border-b border-[var(--border-strong)] flex-1 min-w-[220px] max-w-[520px]"
            role="img"
            aria-label="Hourly webhook delivery activity over the 24 hours up to the last event"
          >
            {hourlyTicks.map((tick) => {
              const barClass =
                tick.state === "fail"
                  ? "bg-[var(--status-failed)] h-4"
                  : tick.state === "ok"
                    ? "bg-[var(--status-delivered)] h-4"
                    : tick.state === "pending"
                      ? "bg-[var(--status-retrying)] h-3"
                      : "bg-[var(--border-hairline)] h-1.5";
              return (
                <span
                  key={tick.idx}
                  title={tick.label}
                  className={`flex-1 min-w-[3px] rounded-t-[1px] ${barClass}`}
                />
              );
            })}
          </div>
        </div>
      </section>

      {/* Two uneven columns: wider event tape left, quick sender + endpoints right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-8 bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[var(--radius-panel)] overflow-hidden">
          <div className="px-4 py-3 border-b border-[var(--border-hairline)] flex items-center justify-between gap-2">
            <h2 className="text-[12px] font-semibold text-[var(--text-primary)]">
              Recent Webhook Events
            </h2>
            <Link
              href="/events"
              className="text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--accent)] hover:underline"
            >
              Open Event Inspector -&gt;
            </Link>
          </div>

          {events.length === 0 ? (
            <div className="p-6 text-[13.5px] text-[var(--text-secondary)]">
              No events recorded yet. Use the{" "}
              <Link
                href="/test-sender"
                className="text-[var(--text-secondary)] hover:text-[var(--accent)] hover:underline"
              >
                Test Sender
              </Link>{" "}
              to send a sample webhook.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border-hairline)] text-[11px] font-medium text-[var(--text-muted)] bg-[var(--bg-rail)]">
                    <th className="py-2 px-3 font-medium">Event</th>
                    <th className="py-2 px-3 font-medium hidden sm:table-cell">Endpoint</th>
                    <th className="py-2 px-3 font-medium hidden md:table-cell">Signature</th>
                    <th className="py-2 px-3 font-medium">Status</th>
                    <th className="py-2 px-3 font-medium text-right hidden md:table-cell">Deliveries</th>
                    <th className="py-2 px-3 font-medium text-right">Time</th>
                    <th className="py-2 px-3 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)] text-[12px]">
                  {events.map((evt) => {
                    const deliveredCount = evt.deliveries.filter(
                      (d) => d.status === "DELIVERED"
                    ).length;
                    const eventType = extractEventType(evt.rawBody);
                    const httpCode = getLatestEventHttpCode(evt);
                    return (
                      <tr
                        key={evt.id}
                        className="odd:bg-transparent even:bg-[var(--bg-inset)]/60 hover:bg-[var(--bg-raised)] transition-colors h-[40px]"
                      >
                        <td className="py-2 px-3 whitespace-nowrap">
                          <div className="font-mono text-[12px] font-medium text-[var(--text-primary)]">
                            {eventType ?? evt.id.slice(0, 14)}
                          </div>
                          {eventType && (
                            <div className="font-mono text-[11px] text-[var(--text-muted)]">
                              {evt.id.slice(0, 14)}
                            </div>
                          )}
                        </td>
                        <td className="py-2 px-3 font-mono text-[11px] text-[var(--text-secondary)] whitespace-nowrap hidden sm:table-cell">
                          /{evt.endpoint.slug}
                        </td>
                        <td className="py-2 px-3 hidden md:table-cell">
                          <StatusBadge status={evt.signatureStatus} />
                        </td>
                        <td className="py-2 px-3">
                          <StatusBadge status={evt.status} code={httpCode} />
                        </td>
                        <td className="py-2 px-3 font-mono text-[11px] tabular-nums text-[var(--text-secondary)] whitespace-nowrap text-right hidden md:table-cell">
                          {evt.deliveries.length === 0
                            ? "0 matched"
                            : `${deliveredCount}/${evt.deliveries.length} ok`}
                        </td>
                        <td className="py-2 px-3 font-mono text-[11px] tabular-nums text-[var(--text-muted)] whitespace-nowrap text-right">
                          {formatTimeHms(evt.receivedAt)}
                        </td>
                        <td className="py-2 px-3 text-right whitespace-nowrap">
                          <Link
                            href={`/events?selected=${evt.id}`}
                            className="text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--accent)] hover:underline"
                          >
                            Inspect
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <div className="lg:col-span-4 space-y-6">
          <section className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[var(--radius-panel)] overflow-hidden">
            <div className="px-4 py-3 border-b border-[var(--border-hairline)] flex items-center justify-between gap-2">
              <h2 className="text-[12px] font-semibold text-[var(--text-primary)]">
                Quick Test Sender (Local Sim)
              </h2>
              <span className="px-1.5 py-0.5 text-[11px] font-medium bg-[var(--status-retrying-bg)] text-[var(--status-retrying)] border border-[var(--status-retrying-border)] rounded-[var(--radius-chip)] shrink-0">
                Simulation
              </span>
            </div>
            <div className="p-4 space-y-3">
              <div>
                <label
                  htmlFor="quick-sender-endpoint"
                  className="block text-[12px] font-medium text-[var(--text-primary)] mb-1"
                >
                  Target endpoint
                </label>
                <select
                  id="quick-sender-endpoint"
                  value={selectedEndpointId}
                  onChange={(e) => setSelectedEndpointId(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-[12px] bg-[var(--bg-inset)] text-[var(--text-primary)] border border-[var(--border-hairline)] rounded-[var(--radius-control)] font-mono"
                >
                  {endpoints.map((ep) => (
                    <option key={ep.id} value={ep.id}>
                      {ep.name} (/api/ingest/{ep.slug})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="quick-sender-preset"
                  className="block text-[12px] font-medium text-[var(--text-primary)] mb-1"
                >
                  Scenario preset
                </label>
                <select
                  id="quick-sender-preset"
                  value={presetId}
                  onChange={(e) => setPresetId(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-[12px] bg-[var(--bg-inset)] text-[var(--text-primary)] border border-[var(--border-hairline)] rounded-[var(--radius-control)]"
                >
                  {QUICK_PRESETS.map((preset) => (
                    <option key={preset.id} value={preset.id}>
                      {preset.label}
                    </option>
                  ))}
                </select>
              </div>
              <ProgressButton
                type="button"
                busy={sending}
                busyLabel="Sending signed webhook..."
                disabled={endpoints.length === 0}
                onClick={handleQuickSend}
                className="w-full py-2 px-3 text-[12.5px] font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] active:bg-[var(--accent-pressed)] text-[var(--text-on-accent)] rounded-[var(--radius-control)]"
              >
                Send Test Webhook
              </ProgressButton>
              {endpoints.length === 0 && (
                <p className="text-[11px] text-[var(--text-muted)]">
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

              {sendStatus && (
                <div className="p-3 text-[12px] bg-[var(--bg-inset)] border border-[var(--border-hairline)] rounded-[var(--radius-control)] space-y-1">
                  <div className="font-mono text-[11px] font-semibold text-[var(--text-primary)]">
                    HTTP {formatHttpStatusWithWord(sendStatus.httpStatus)}
                  </div>
                  <div className="text-[var(--text-secondary)]">{sendStatus.message}</div>
                  {sendStatus.eventId && (
                    <Link
                      href={`/events?selected=${sendStatus.eventId}`}
                      className="inline-block text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--accent)] hover:underline pt-0.5"
                    >
                      Watch delivery in Inspector -&gt;
                    </Link>
                  )}
                </div>
              )}
            </div>
          </section>

          <section className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[var(--radius-panel)] overflow-hidden">
            <div className="px-4 py-3 border-b border-[var(--border-hairline)] flex items-center justify-between">
              <h2 className="text-[12px] font-semibold text-[var(--text-primary)]">
                Inbound Endpoints
              </h2>
              <Link
                href="/endpoints"
                className="text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--accent)] hover:underline"
              >
                Manage
              </Link>
            </div>
            <div className="divide-y divide-[var(--border-hairline)]">
              {endpoints.length === 0 ? (
                <div className="p-4 text-[13px] text-[var(--text-secondary)]">
                  No endpoints created yet.{" "}
                  <Link
                    href="/endpoints"
                    className="text-[var(--text-secondary)] hover:text-[var(--accent)] hover:underline"
                  >
                    Create one
                  </Link>{" "}
                  to start receiving webhooks.
                </div>
              ) : (
                endpoints.map((ep) => (
                  <div
                    key={ep.id}
                    className="p-3.5 flex items-start justify-between gap-2 odd:bg-transparent even:bg-[var(--bg-inset)]/60 hover:bg-[var(--bg-raised)] transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Link
                          href={`/endpoints/${ep.id}`}
                          className="text-[13px] font-semibold text-[var(--text-primary)] hover:text-[var(--accent)] truncate"
                        >
                          {ep.name}
                        </Link>
                        <StatusBadge status={ep.active ? "ACTIVE" : "PAUSED"} />
                      </div>
                      <div className="mt-1 text-[11px] font-mono text-[var(--text-secondary)] truncate">
                        /api/ingest/{ep.slug}
                      </div>
                      <div className="mt-1 text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                        {ep.destinations.length} dest · {ep._count?.events ?? 0} events
                      </div>
                    </div>
                    <Link
                      href={`/endpoints/${ep.id}`}
                      className="text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline shrink-0"
                    >
                      Settings
                    </Link>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
