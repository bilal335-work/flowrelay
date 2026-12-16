"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { DashboardStats, EndpointRecord, EventRecord } from "@/lib/types";
import { ProgressButton } from "./controls/ProgressButton";
import { StatusBadge } from "./StatusBadge";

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

function formatTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleTimeString([], { hour12: false, hour: "2-digit", minute: "2-digit", second: "2-digit" });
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
          label: `${hourLabel}: ${bucket.failCount} failed, ${bucket.okCount} ok`,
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
          label: `${hourLabel}: ${bucket.pendingCount} queued/filtered`,
        };
      }
      return {
        idx,
        state: "idle" as const,
        label: `${hourLabel}: no events`,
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
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-[#e8eae4]">
            Operations Console
          </h1>
          <p className="text-xs text-[#9aa294] max-w-[65ch]">
            Live metrics computed from stored webhook events and delivery attempts in SQLite.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void refreshData()}
            className="px-2.5 py-1.5 text-xs font-mono bg-[#111411] text-[#e8eae4] border border-[#262b26] hover:border-[#3a403a] rounded-[3px] cursor-pointer"
          >
            Refresh
          </button>
          <Link
            href="/test-sender"
            className="px-2.5 py-1.5 text-xs font-mono bg-[#111411] text-[#e8eae4] border border-[#262b26] hover:border-[#3a403a] rounded-[3px]"
          >
            Open Test Sender
          </Link>
        </div>
      </div>

      <section className="bg-[#111411] border border-[#262b26] rounded-[4px] overflow-hidden">
        <div className="grid grid-cols-2 lg:grid-cols-4 [&>*:nth-child(odd)]:border-r [&>*:nth-child(odd)]:border-[#262b26] [&>*:nth-child(n+3)]:border-t [&>*:nth-child(n+3)]:border-[#262b26] lg:[&>*]:border-t-0 lg:[&>*:not(:last-child)]:border-r lg:[&>*]:border-[#262b26]">
          <div className="px-4 py-3">
            <div className="text-[10px] font-mono uppercase tracking-wider text-[#7c8378]">
              Received Events
            </div>
            <div className="mt-1 text-2xl font-mono font-semibold tabular-nums text-[#e8eae4]">
              {stats.received}
            </div>
          </div>
          <div className="px-4 py-3">
            <div className="text-[10px] font-mono uppercase tracking-wider text-[#7c8378]">
              Delivered
            </div>
            <div className="mt-1 text-2xl font-mono font-semibold tabular-nums text-[#4ade80]">
              {stats.delivered}
            </div>
          </div>
          <div className="px-4 py-3">
            <div className="text-[10px] font-mono uppercase tracking-wider text-[#7c8378]">
              Retrying / Queued
            </div>
            <div className="mt-1 text-2xl font-mono font-semibold tabular-nums text-[#fbbf24]">
              {stats.retrying}
            </div>
          </div>
          <div className="px-4 py-3">
            <div className="text-[10px] font-mono uppercase tracking-wider text-[#7c8378]">
              Failed / Dead Letters
            </div>
            <div className="mt-1 flex items-baseline gap-2 flex-wrap">
              <span className="text-2xl font-mono font-semibold tabular-nums text-[#f87171]">
                {stats.failed}
              </span>
              <span className="text-[11px] font-mono text-[#7c8378]">
                ({stats.deadLetterCount} dead-lettered)
              </span>
            </div>
          </div>
        </div>

        <div className="border-t border-[#262b26] bg-[#131613] px-4 py-2 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-[10px] font-mono uppercase tracking-wider text-[#7c8378]">
            <span>24H DELIVERY TICKS TO LAST EVENT</span>
            <span className="hidden sm:inline-flex items-center gap-2">
              <span className="inline-flex items-center gap-1">
                <span className="w-1.5 h-2.5 bg-[#4ade80] inline-block rounded-[1px]" />
                OK
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-1.5 h-2.5 bg-[#f87171] inline-block rounded-[1px]" />
                FAIL
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-1.5 h-2.5 bg-[#262b26] inline-block rounded-[1px]" />
                IDLE
              </span>
            </span>
          </div>
          <div
            className="flex items-center gap-1"
            role="img"
            aria-label="Hourly webhook delivery activity over the 24 hours up to the last event"
          >
            {hourlyTicks.map((tick) => {
              const colorClass =
                tick.state === "fail"
                  ? "bg-[#f87171]"
                  : tick.state === "ok"
                    ? "bg-[#4ade80]"
                    : tick.state === "pending"
                      ? "bg-[#fbbf24]"
                      : "bg-[#262b26]";
              return (
                <span
                  key={tick.idx}
                  title={tick.label}
                  className={`w-1.5 sm:w-2 h-3.5 rounded-[1px] ${colorClass}`}
                />
              );
            })}
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <section className="lg:col-span-8 bg-[#111411] border border-[#262b26] rounded-[4px] overflow-hidden">
          <div className="px-4 py-2.5 bg-[#151815] border-b border-[#262b26] flex items-center justify-between">
            <h2 className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[#e8eae4]">
              Recent Webhook Events
            </h2>
            <Link
              href="/events"
              className="text-xs font-mono text-[#b7e04a] hover:text-[#c9ec6d] hover:underline"
            >
              Open Event Inspector -&gt;
            </Link>
          </div>

          {events.length === 0 ? (
            <div className="p-6 text-xs text-[#9aa294]">
              No events recorded yet. Use the{" "}
              <Link
                href="/test-sender"
                className="text-[#b7e04a] hover:text-[#c9ec6d] hover:underline"
              >
                Test Sender
              </Link>{" "}
              to send a sample webhook.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#262b26] text-[10px] font-mono uppercase tracking-wider text-[#7c8378] bg-[#131613]">
                    <th className="py-2 px-3 font-medium">Time</th>
                    <th className="py-2 px-3 font-medium">Event ID</th>
                    <th className="py-2 px-3 font-medium hidden sm:table-cell">Endpoint</th>
                    <th className="py-2 px-3 font-medium hidden sm:table-cell">Sig</th>
                    <th className="py-2 px-3 font-medium">Status</th>
                    <th className="py-2 px-3 font-medium hidden md:table-cell">Deliveries</th>
                    <th className="py-2 px-3 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1d211d] text-xs">
                  {events.map((evt) => {
                    const deliveredCount = evt.deliveries.filter(
                      (d) => d.status === "DELIVERED"
                    ).length;
                    return (
                      <tr key={evt.id} className="hover:bg-[#151815] transition-colors">
                        <td className="py-2 px-3 font-mono text-[11px] tabular-nums text-[#9aa294] whitespace-nowrap">
                          {formatTime(evt.receivedAt)}
                        </td>
                        <td className="py-2 px-3 font-mono text-[11px] text-[#e8eae4] whitespace-nowrap">
                          {evt.id.slice(0, 14)}
                        </td>
                        <td className="py-2 px-3 font-mono text-[11px] text-[#a7ada3] whitespace-nowrap hidden sm:table-cell">
                          /{evt.endpoint.slug}
                        </td>
                        <td className="py-2 px-3 hidden sm:table-cell">
                          <StatusBadge status={evt.signatureStatus} />
                        </td>
                        <td className="py-2 px-3">
                          <StatusBadge status={evt.status} />
                        </td>
                        <td className="py-2 px-3 font-mono text-[11px] tabular-nums text-[#9aa294] whitespace-nowrap hidden md:table-cell">
                          {evt.deliveries.length === 0
                            ? "0 matched"
                            : `${deliveredCount}/${evt.deliveries.length} ok`}
                        </td>
                        <td className="py-2 px-3 text-right whitespace-nowrap">
                          <Link
                            href={`/events?selected=${evt.id}`}
                            className="text-xs font-mono text-[#b7e04a] hover:text-[#c9ec6d] hover:underline"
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

        <div className="lg:col-span-4 space-y-4">
          <section className="bg-[#111411] border border-[#262b26] rounded-[4px] overflow-hidden">
            <div className="px-4 py-2.5 bg-[#151815] border-b border-[#262b26] flex items-center justify-between gap-2">
              <h2 className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[#e8eae4]">
                Quick Test Sender (Local Sim)
              </h2>
              <span className="px-1.5 py-0.5 text-[10px] font-mono bg-[#2a2110] text-[#fbbf24] border border-[#57451a] rounded-[2px] shrink-0">
                SIMULATION
              </span>
            </div>
            <div className="p-4 space-y-3">
              <div>
                <label
                  htmlFor="quick-sender-endpoint"
                  className="block text-[11px] font-mono text-[#9aa294] mb-1"
                >
                  Target Endpoint
                </label>
                <select
                  id="quick-sender-endpoint"
                  value={selectedEndpointId}
                  onChange={(e) => setSelectedEndpointId(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs bg-[#0d0f0d] text-[#e8eae4] border border-[#262b26] focus:border-[#b7e04a] focus:outline-none rounded-[3px] font-mono"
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
                  className="block text-[11px] font-mono text-[#9aa294] mb-1"
                >
                  Scenario Preset
                </label>
                <select
                  id="quick-sender-preset"
                  value={presetId}
                  onChange={(e) => setPresetId(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs bg-[#0d0f0d] text-[#e8eae4] border border-[#262b26] focus:border-[#b7e04a] focus:outline-none rounded-[3px]"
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
                className="w-full py-2 text-xs font-medium bg-[#b7e04a] hover:bg-[#c9ec6d] text-[#0a0c0a] rounded-[3px]"
              >
                Send Test Webhook
              </ProgressButton>
              {endpoints.length === 0 && (
                <p className="text-[11px] text-[#9aa294]">
                  Create an endpoint first in{" "}
                  <Link
                    href="/endpoints"
                    className="text-[#b7e04a] hover:text-[#c9ec6d] hover:underline"
                  >
                    Endpoints
                  </Link>
                  .
                </p>
              )}

              {sendStatus && (
                <div className="p-2.5 text-xs bg-[#151815] border border-[#262b26] rounded-[3px] space-y-1">
                  <div className="font-mono text-[11px] text-[#e8eae4]">
                    HTTP {sendStatus.httpStatus}
                  </div>
                  <div className="text-[#a7ada3]">{sendStatus.message}</div>
                  {sendStatus.eventId && (
                    <Link
                      href={`/events?selected=${sendStatus.eventId}`}
                      className="inline-block text-xs font-mono text-[#b7e04a] hover:text-[#c9ec6d] hover:underline"
                    >
                      Watch delivery in Inspector -&gt;
                    </Link>
                  )}
                </div>
              )}
            </div>
          </section>

          <section className="bg-[#111411] border border-[#262b26] rounded-[4px] overflow-hidden">
            <div className="px-4 py-2.5 bg-[#151815] border-b border-[#262b26] flex items-center justify-between">
              <h2 className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[#e8eae4]">
                Inbound Endpoints
              </h2>
              <Link
                href="/endpoints"
                className="text-xs font-mono text-[#b7e04a] hover:text-[#c9ec6d] hover:underline"
              >
                Manage
              </Link>
            </div>
            <div className="divide-y divide-[#1d211d]">
              {endpoints.length === 0 ? (
                <div className="p-4 text-xs text-[#9aa294]">
                  No endpoints created yet.{" "}
                  <Link
                    href="/endpoints"
                    className="text-[#b7e04a] hover:text-[#c9ec6d] hover:underline"
                  >
                    Create one
                  </Link>{" "}
                  to start receiving webhooks.
                </div>
              ) : (
                endpoints.map((ep) => (
                  <div key={ep.id} className="p-3.5 flex items-start justify-between gap-2 hover:bg-[#151815] transition-colors">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Link
                          href={`/endpoints/${ep.id}`}
                          className="text-xs font-semibold text-[#e8eae4] hover:text-[#b7e04a] truncate"
                        >
                          {ep.name}
                        </Link>
                        <StatusBadge status={ep.active ? "ACTIVE" : "PAUSED"} />
                      </div>
                      <div className="mt-1 text-[11px] font-mono text-[#9aa294] truncate">
                        /api/ingest/{ep.slug}
                      </div>
                      <div className="mt-1 text-[11px] font-mono text-[#7c8378]">
                        {ep.destinations.length} destination(s) · {ep._count?.events ?? 0} event(s)
                      </div>
                    </div>
                    <Link
                      href={`/endpoints/${ep.id}`}
                      className="text-xs font-mono text-[#b7e04a] hover:text-[#c9ec6d] hover:underline shrink-0"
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
