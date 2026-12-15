"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { DashboardStats, EndpointRecord, EventRecord } from "@/lib/types";
import { StatusBadge } from "./StatusBadge";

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
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-[#16181d]">
            Operations Console
          </h1>
          <p className="text-xs text-[#535865]">
            Live metrics computed from stored webhook events and delivery attempts in SQLite.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void refreshData()}
            className="px-2.5 py-1.5 text-xs font-medium bg-[#ffffff] border border-[#dcdcd6] hover:border-[#c4c4bc] rounded-[3px] cursor-pointer"
          >
            Refresh
          </button>
          <Link
            href="/test-sender"
            className="px-3 py-1.5 text-xs font-medium bg-[#0f766e] hover:bg-[#0c625b] text-[#ffffff] rounded-[3px]"
          >
            Open Test Sender
          </Link>
        </div>
      </div>

      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-[#ffffff] border border-[#dcdcd6] rounded-[4px] px-4 py-3">
          <div className="text-[11px] font-mono uppercase tracking-wide text-[#707684]">
            Received Events
          </div>
          <div className="mt-1 text-2xl font-mono font-semibold text-[#16181d]">
            {stats.received}
          </div>
        </div>
        <div className="bg-[#ffffff] border border-[#dcdcd6] rounded-[4px] px-4 py-3">
          <div className="text-[11px] font-mono uppercase tracking-wide text-[#166534]">
            Delivered
          </div>
          <div className="mt-1 text-2xl font-mono font-semibold text-[#166534]">
            {stats.delivered}
          </div>
        </div>
        <div className="bg-[#ffffff] border border-[#dcdcd6] rounded-[4px] px-4 py-3">
          <div className="text-[11px] font-mono uppercase tracking-wide text-[#92400e]">
            Retrying / Queued
          </div>
          <div className="mt-1 text-2xl font-mono font-semibold text-[#92400e]">
            {stats.retrying}
          </div>
        </div>
        <div className="bg-[#ffffff] border border-[#dcdcd6] rounded-[4px] px-4 py-3">
          <div className="text-[11px] font-mono uppercase tracking-wide text-[#991b1b]">
            Failed / Dead Letters
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-mono font-semibold text-[#991b1b]">
              {stats.failed}
            </span>
            <span className="text-[11px] font-mono text-[#707684]">
              ({stats.deadLetterCount} dead-lettered)
            </span>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <section className="lg:col-span-8 bg-[#ffffff] border border-[#dcdcd6] rounded-[4px] overflow-hidden">
          <div className="px-4 py-2.5 bg-[#f9f9f6] border-b border-[#dcdcd6] flex items-center justify-between">
            <h2 className="text-xs font-mono font-semibold uppercase tracking-wide text-[#16181d]">
              Recent Webhook Events
            </h2>
            <Link
              href="/events"
              className="text-xs font-medium text-[#0f766e] hover:underline"
            >
              Open Event Inspector -&gt;
            </Link>
          </div>

          {events.length === 0 ? (
            <div className="p-6 text-xs text-[#535865]">
              No events recorded yet. Use the Test Sender to send a sample webhook.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#dcdcd6] text-[11px] font-mono text-[#707684] bg-[#fcfcfa]">
                    <th className="py-2 px-3 font-medium">Time</th>
                    <th className="py-2 px-3 font-medium">Event ID</th>
                    <th className="py-2 px-3 font-medium">Endpoint</th>
                    <th className="py-2 px-3 font-medium">Sig</th>
                    <th className="py-2 px-3 font-medium">Status</th>
                    <th className="py-2 px-3 font-medium">Deliveries</th>
                    <th className="py-2 px-3 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ecece6] text-xs">
                  {events.map((evt) => {
                    const deliveredCount = evt.deliveries.filter(
                      (d) => d.status === "DELIVERED"
                    ).length;
                    return (
                      <tr key={evt.id} className="hover:bg-[#f9f9f6]">
                        <td className="py-2 px-3 font-mono text-[11px] text-[#535865] whitespace-nowrap">
                          {formatTime(evt.receivedAt)}
                        </td>
                        <td className="py-2 px-3 font-mono text-[11px] text-[#16181d]">
                          {evt.id.slice(0, 14)}
                        </td>
                        <td className="py-2 px-3 font-mono text-[11px] text-[#4e5461]">
                          /{evt.endpoint.slug}
                        </td>
                        <td className="py-2 px-3">
                          <StatusBadge status={evt.signatureStatus} />
                        </td>
                        <td className="py-2 px-3">
                          <StatusBadge status={evt.status} />
                        </td>
                        <td className="py-2 px-3 font-mono text-[11px] text-[#535865]">
                          {evt.deliveries.length === 0
                            ? "0 matched"
                            : `${deliveredCount}/${evt.deliveries.length} ok`}
                        </td>
                        <td className="py-2 px-3 text-right">
                          <Link
                            href={`/events?selected=${evt.id}`}
                            className="text-xs font-medium text-[#0f766e] hover:underline"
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
          <section className="bg-[#ffffff] border border-[#dcdcd6] rounded-[4px] overflow-hidden">
            <div className="px-4 py-2.5 bg-[#f9f9f6] border-b border-[#dcdcd6] flex items-center justify-between">
              <h2 className="text-xs font-mono font-semibold uppercase tracking-wide text-[#16181d]">
                Quick Test Sender (Local Sim)
              </h2>
              <span className="px-1.5 py-0.5 text-[10px] font-mono bg-[#fffbeb] text-[#92400e] border border-[#fde68a] rounded-[3px]">
                SIMULATION
              </span>
            </div>
            <div className="p-4 space-y-3">
              <div>
                <label className="block text-[11px] font-mono text-[#535865] mb-1">
                  Target Endpoint
                </label>
                <select
                  value={selectedEndpointId}
                  onChange={(e) => setSelectedEndpointId(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs bg-[#ffffff] border border-[#dcdcd6] rounded-[3px] font-mono"
                >
                  {endpoints.map((ep) => (
                    <option key={ep.id} value={ep.id}>
                      {ep.name} (/api/ingest/{ep.slug})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-mono text-[#535865] mb-1">
                  Scenario Preset
                </label>
                <select
                  value={presetId}
                  onChange={(e) => setPresetId(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs bg-[#ffffff] border border-[#dcdcd6] rounded-[3px]"
                >
                  {QUICK_PRESETS.map((preset) => (
                    <option key={preset.id} value={preset.id}>
                      {preset.label}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={handleQuickSend}
                disabled={sending || endpoints.length === 0}
                className="w-full py-2 text-xs font-medium bg-[#0f766e] hover:bg-[#0c625b] text-[#ffffff] rounded-[3px] cursor-pointer disabled:opacity-50"
              >
                {sending ? "Sending signed webhook..." : "Send Test Webhook"}
              </button>

              {sendStatus && (
                <div className="p-2.5 text-xs bg-[#f9f9f6] border border-[#dcdcd6] rounded-[3px] space-y-1">
                  <div className="font-mono text-[11px] text-[#16181d]">
                    HTTP {sendStatus.httpStatus}
                  </div>
                  <div className="text-[#4e5461]">{sendStatus.message}</div>
                  {sendStatus.eventId && (
                    <Link
                      href={`/events?selected=${sendStatus.eventId}`}
                      className="inline-block text-xs font-medium text-[#0f766e] hover:underline"
                    >
                      Watch delivery in Inspector -&gt;
                    </Link>
                  )}
                </div>
              )}
            </div>
          </section>

          <section className="bg-[#ffffff] border border-[#dcdcd6] rounded-[4px] overflow-hidden">
            <div className="px-4 py-2.5 bg-[#f9f9f6] border-b border-[#dcdcd6] flex items-center justify-between">
              <h2 className="text-xs font-mono font-semibold uppercase tracking-wide text-[#16181d]">
                Inbound Endpoints
              </h2>
              <Link
                href="/endpoints"
                className="text-xs font-medium text-[#0f766e] hover:underline"
              >
                Manage
              </Link>
            </div>
            <div className="divide-y divide-[#ecece6]">
              {endpoints.length === 0 ? (
                <div className="p-4 text-xs text-[#535865]">No endpoints created yet.</div>
              ) : (
                endpoints.map((ep) => (
                  <div key={ep.id} className="p-3.5 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <Link
                          href={`/endpoints/${ep.id}`}
                          className="text-xs font-semibold text-[#16181d] hover:text-[#0f766e] truncate"
                        >
                          {ep.name}
                        </Link>
                        <StatusBadge status={ep.active ? "ACTIVE" : "PAUSED"} />
                      </div>
                      <div className="mt-1 text-[11px] font-mono text-[#535865] truncate">
                        /api/ingest/{ep.slug}
                      </div>
                      <div className="mt-1 text-[11px] text-[#707684]">
                        {ep.destinations.length} destination(s) · {ep._count?.events ?? 0} event(s)
                      </div>
                    </div>
                    <Link
                      href={`/endpoints/${ep.id}`}
                      className="text-xs text-[#0f766e] hover:underline shrink-0"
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
