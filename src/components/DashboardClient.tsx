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
    tag: "/standard-retry",
    label: "Standard order (503 → 200 retry)",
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
    tag: "/rush-dead-letter",
    label: "Rush order (502 → Dead letter)",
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
    tag: "/draft-filtered",
    label: "Draft quote (filtered out)",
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

function CardMenuButton({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      aria-label={label}
      title={label}
      className="w-8 h-8 rounded-full border border-[var(--border-hairline)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-raised)] flex items-center justify-center text-[var(--text-secondary)] transition-colors shrink-0"
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
        <circle cx="5" cy="12" r="1.8" />
        <circle cx="12" cy="12" r="1.8" />
        <circle cx="19" cy="12" r="1.8" />
      </svg>
    </Link>
  );
}

/* Zentra-style crisp dot-matrix bar sparkline */
function DotMatrixSpark({
  values,
  tone,
  peakLabel,
}: {
  values: number[];
  tone: "green" | "blue";
  peakLabel: string;
}) {
  const max = Math.max(...values, 1);
  const peakIdx = values.indexOf(Math.max(...values));
  const rows = 4;

  const palette =
    tone === "green"
      ? {
          peak: "bg-[#16a34a]",
          mid: "bg-[#4ade80]",
          low: "bg-[#bbf7d0]",
          empty: "bg-transparent",
        }
      : {
          peak: "bg-[#2563eb]",
          mid: "bg-[#60a5fa]",
          low: "bg-[#bfdbfe]",
          empty: "bg-transparent",
        };

  return (
    <div className="flex flex-col items-center gap-1.5">
      <span className="px-2.5 py-0.5 rounded-full bg-white border border-[var(--border-hairline)] shadow-[0_2px_8px_rgba(15,23,42,0.06)] text-[10.5px] font-medium text-[var(--text-secondary)] whitespace-nowrap">
        {peakLabel}
      </span>
      <div className="flex items-end gap-1.5 h-[42px]" aria-hidden="true">
        {values.map((val, colIdx) => {
          const filledRows = Math.max(1, Math.round((val / max) * rows));
          const isPeak = colIdx === peakIdx && val > 0;
          return (
            <div key={colIdx} className="flex flex-col-reverse gap-1">
              {Array.from({ length: rows }, (_, rowIdx) => {
                const active = rowIdx < filledRows;
                const dotColor = !active
                  ? palette.empty
                  : isPeak
                    ? palette.peak
                    : rowIdx >= 2
                      ? palette.mid
                      : palette.low;
                return (
                  <span
                    key={rowIdx}
                    className={`w-[7px] h-[7px] rounded-full transition-colors ${dotColor}`}
                  />
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function DashboardClient({
  initialStats,
  initialEvents,
  initialEndpoints,
}: DashboardClientProps) {
  const [stats, setStats] = useState<DashboardStats>(initialStats);
  const [events, setEvents] = useState<EventRecord[]>(initialEvents);
  const [endpoints] = useState<EndpointRecord[]>(initialEndpoints);

  const [selectedStage, setSelectedStage] = useState<number>(3);
  const [insightIdx, setInsightIdx] = useState<number>(0);
  const [selectedEndpointId, setSelectedEndpointId] = useState<string>(
    initialEndpoints[0]?.id ?? ""
  );
  const [presetId, setPresetId] = useState<string>(QUICK_PRESETS[0].id);
  const [sending, setSending] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [copiedIngest, setCopiedIngest] = useState(false);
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

  // Derive real pipeline & delivery metrics from workspace data
  const metrics = useMemo(() => {
    const totalDeliveries = events.reduce((sum, e) => sum + e.deliveries.length, 0);
    const deliveredDeliveries = events.reduce(
      (sum, e) => sum + e.deliveries.filter((d) => d.status === "DELIVERED").length,
      0
    );
    const verifiedEvents = events.filter((e) => e.signatureStatus === "VALID").length;
    const routedEvents = events.filter((e) => e.deliveries.length > 0).length;
    const totalDestinations = endpoints.reduce((sum, ep) => sum + ep.destinations.length, 0);
    const totalAttempts = events.reduce(
      (sum, e) => sum + e.deliveries.reduce((s, d) => s + d.attemptCount, 0),
      0
    );

    const deliveryRate =
      totalDeliveries > 0
        ? Math.round((deliveredDeliveries / totalDeliveries) * 100)
        : stats.received > 0
          ? Math.round((stats.delivered / stats.received) * 100)
          : 100;

    const receivedCount = Math.max(stats.received, events.length);
    const maxStage = Math.max(receivedCount, totalDeliveries, 1);

    const stages = [
      {
        label: "Inbound Received",
        short: "Received",
        count: receivedCount,
        pct: 100,
        note: "Stored raw in SQLite WAL",
        heightPct: Math.max(28, Math.round((receivedCount / maxStage) * 100)),
      },
      {
        label: "HMAC Verified",
        short: "Verified",
        count: verifiedEvents,
        pct: receivedCount > 0 ? Math.round((verifiedEvents / receivedCount) * 100) : 0,
        note: "Signed with X-FlowRelay-Signature",
        heightPct: Math.max(24, Math.round((verifiedEvents / maxStage) * 100)),
      },
      {
        label: "Matched Rules",
        short: "Routed",
        count: routedEvents,
        pct: receivedCount > 0 ? Math.round((routedEvents / receivedCount) * 100) : 0,
        note: `${totalDeliveries} delivery job${totalDeliveries === 1 ? "" : "s"} queued`,
        heightPct: Math.max(22, Math.round((routedEvents / maxStage) * 100)),
      },
      {
        label: "Delivered 2xx",
        short: "Delivered",
        count: deliveredDeliveries,
        pct: deliveryRate,
        note: `${deliveredDeliveries}/${totalDeliveries || 0} outbound jobs succeeded`,
        heightPct: Math.max(22, Math.round((deliveredDeliveries / maxStage) * 100)),
      },
      {
        label: "Dead Letters",
        short: "Dead Letters",
        count: stats.deadLetterCount,
        pct: totalDeliveries > 0 ? Math.round((stats.deadLetterCount / totalDeliveries) * 100) : 0,
        note: stats.deadLetterCount > 0 ? "Exhausted retries · ready for replay" : "Queue clear",
        heightPct: Math.max(16, Math.round((stats.deadLetterCount / maxStage) * 100)),
      },
    ];

    return {
      totalDeliveries,
      deliveredDeliveries,
      verifiedEvents,
      routedEvents,
      totalDestinations,
      totalAttempts,
      deliveryRate,
      stages,
    };
  }, [events, endpoints, stats]);

  // 12-slot step-line chart built across recent events' actual time window so freshly seeded workspaces show rich distribution
  const stepSeries = useMemo(() => {
    const slots = 12;
    if (nowHourMs === null || events.length === 0) {
      return {
        values: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
        peak: 0,
        startLabel: "-24h",
        mid1Label: "-16h",
        mid2Label: "-8h",
      };
    }
    const timestamps = events
      .map((evt) => new Date(evt.receivedAt).getTime())
      .filter((ts) => !Number.isNaN(ts));
    if (timestamps.length === 0) {
      return {
        values: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
        peak: 0,
        startLabel: "-24h",
        mid1Label: "-16h",
        mid2Label: "-8h",
      };
    }

    const latestMs = Math.max(...timestamps);
    const earliestMs = Math.min(...timestamps);
    const spanMs = Math.max(latestMs - earliestMs, 15 * 60 * 1000); // at least 15m span
    const startMs = latestMs - spanMs;
    const bucketMs = spanMs / slots;
    const counts = Array.from({ length: slots }, () => 0);

    for (const evt of events) {
      const ts = new Date(evt.receivedAt).getTime();
      if (Number.isNaN(ts)) continue;
      const idx = Math.min(slots - 1, Math.max(0, Math.floor((ts - startMs) / bucketMs)));
      counts[idx] += Math.max(1, evt.deliveries.length);
    }

    const fmtHm = (ms: number) =>
      new Date(ms).toLocaleTimeString([], { hour12: false, hour: "2-digit", minute: "2-digit" });

    return {
      values: counts,
      peak: Math.max(...counts),
      startLabel: fmtHm(startMs),
      mid1Label: fmtHm(startMs + spanMs / 3),
      mid2Label: fmtHm(startMs + (spanMs * 2) / 3),
    };
  }, [events, nowHourMs]);

  // Build 7-bar dot-matrix series for Deliveries & Endpoints
  const deliveryDots = useMemo(() => {
    const arr = Array.from({ length: 7 }, (_, i) => {
      const e = events[i];
      if (!e) return i % 2 === 0 ? 1 : 2;
      return Math.max(1, e.deliveries.reduce((s, d) => s + Math.max(1, d.attemptCount), 0));
    });
    return arr.reverse();
  }, [events]);

  const endpointDots = useMemo(() => {
    const base = endpoints.map((ep) => Math.max(1, ep.destinations.length + (ep._count?.events ?? 0)));
    while (base.length < 7) {
      base.push(base.length % 2 === 0 ? 1 : 2);
    }
    return base.slice(0, 7);
  }, [endpoints]);

  // 3 rotating live workspace insights for Zentra glass card
  const insights = useMemo(() => {
    return [
      {
        stat: `${metrics.deliveryRate}%`,
        headline:
          stats.deadLetterCount > 0
            ? `${stats.deadLetterCount} dead-letter job ready for one-click replay.`
            : "All matched outbound deliveries completed cleanly.",
        body:
          stats.deadLetterCount > 0
            ? "Legacy ERP Bridge exhausted automatic backoff retries. Open Dead Letters to inspect the HTTP 502 response and replay."
            : "Every active destination returned HTTP 2xx with full HMAC-SHA256 signing and SSRF checks verified.",
        cta: stats.deadLetterCount > 0 ? "Replay dead letters →" : "Open inspector →",
        href: stats.deadLetterCount > 0 ? "/dead-letters" : "/events",
      },
      {
        stat: `${metrics.verifiedEvents}/${Math.max(stats.received, events.length)}`,
        headline: "Inbound events passed HMAC-SHA256 verification.",
        body: "FlowRelay verifies raw request bytes with timingSafeEqual and strips Cookie and Authorization headers before storing.",
        cta: "Inspect signatures →",
        href: "/events",
      },
      {
        stat: `${metrics.totalDestinations}`,
        headline: `Active destination routes across ${endpoints.length} endpoint${endpoints.length === 1 ? "" : "s"}.`,
        body: "Each destination runs independent dot-path filter rules, field mappings, custom headers, and SSRF validation.",
        cta: "Configure routing →",
        href: "/endpoints",
      },
    ];
  }, [metrics, stats, events.length, endpoints.length]);

  const activeInsight = insights[insightIdx % insights.length];
  const activeStage = metrics.stages[selectedStage] ?? metrics.stages[3];
  const activePreset = QUICK_PRESETS.find((p) => p.id === presetId) ?? QUICK_PRESETS[0];
  const activeEndpoint = endpoints.find((ep) => ep.id === selectedEndpointId) ?? endpoints[0];

  const refreshData = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true);
    try {
      const res = await fetch("/api/events?limit=12", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setEvents(data.events);
      setStats(data.stats);
    } catch {
      // Ignore transient poll errors
    } finally {
      if (manual) setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const hasActive = events.some(
      (e) => e.status === "QUEUED" || e.status === "RETRYING"
    );
    if (!hasActive && !sendStatus?.eventId) return;
    const timer = setInterval(() => {
      void refreshData(false);
    }, 1200);
    return () => clearInterval(timer);
  }, [events, refreshData, sendStatus?.eventId]);

  async function handleQuickSend() {
    if (!selectedEndpointId) return;
    setSending(true);
    setSendStatus(null);
    try {
      const res = await fetch("/api/test-sender", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          endpointId: selectedEndpointId,
          payload: activePreset.payload,
          signatureMode: "valid",
        }),
      });
      const data = await res.json();
      setSendStatus({
        eventId: data.eventId,
        message: data.message || data.error || "Request completed.",
        httpStatus: data.httpStatus ?? res.status,
      });
      await refreshData(false);
    } catch {
      setSendStatus({
        message: "Failed to reach test sender endpoint.",
        httpStatus: 500,
      });
    } finally {
      setSending(false);
    }
  }

  async function handleCopyIngestUrl() {
    if (!activeEndpoint) return;
    try {
      await navigator.clipboard.writeText(
        `${window.location.origin}/api/ingest/${activeEndpoint.slug}`
      );
      setCopiedIngest(true);
      setTimeout(() => setCopiedIngest(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  }

  // Build SVG step-line path for Zentra-style pink Retention/Activity card
  const stepSvg = useMemo(() => {
    const w = 220;
    const h = 112;
    const padTop = 18;
    const padBottom = 6;
    const vals = stepSeries.values;
    const max = Math.max(...vals, 1);
    const stepW = w / vals.length;

    const points: Array<[number, number]> = [];
    let peakX = w / 2;
    let peakY = h - padBottom;

    vals.forEach((v, i) => {
      const x1 = i * stepW;
      const x2 = (i + 1) * stepW;
      const y = h - padBottom - (v / max) * (h - padTop - padBottom);
      points.push([x1, y], [x2, y]);
      if (v === stepSeries.peak && v > 0) {
        peakX = (x1 + x2) / 2;
        peakY = y;
      }
    });

    const lineD = points
      .map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`)
      .join(" ");
    const areaD = `${lineD} L${w},${h} L0,${h} Z`;

    return { lineD, areaD, peakX, peakY, w, h };
  }, [stepSeries]);

  const barBase = Math.max(stats.received, metrics.totalDeliveries, 1);
  const deliveredPct = Math.min(100, Math.max(8, Math.round((metrics.deliveredDeliveries / barBase) * 100)));
  const retryingPct = Math.min(100, Math.max(stats.retrying > 0 ? 18 : 6, Math.round((stats.retrying / barBase) * 100)));
  const failedPct = Math.min(100, Math.max(stats.deadLetterCount > 0 ? 22 : 6, Math.round((stats.deadLetterCount / barBase) * 100)));

  return (
    <div className="space-y-5">
      {/* Zentra-style Overview Header + Pill Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <h1 className="text-[32px] sm:text-[36px] font-medium leading-none tracking-[-0.03em] text-[var(--text-primary)]">
            Overview
          </h1>
          <button
            type="button"
            onClick={handleCopyIngestUrl}
            title={activeEndpoint ? `Copy /api/ingest/${activeEndpoint.slug}` : "Copy ingest URL"}
            className="h-8 px-2.5 rounded-full bg-white border border-[var(--border-hairline)] hover:border-[var(--border-strong)] shadow-[0_1px_2px_rgba(15,23,42,0.04)] inline-flex items-center gap-1.5 text-[11.5px] font-mono text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
              <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
            </svg>
            {copiedIngest ? "Copied URL" : activeEndpoint ? `/${activeEndpoint.slug}` : "Ingest"}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="hidden sm:inline-flex items-center gap-2 h-9 px-3.5 rounded-full bg-white border border-[var(--border-hairline)] text-[12.5px] text-[var(--text-secondary)] shadow-[0_1px_2px_rgba(15,23,42,0.02)]">
            <span className="w-2 h-2 rounded-full bg-[#16a34a]" />
            <span>SQLite WAL · In-process worker</span>
          </div>

          <button
            type="button"
            onClick={() => void refreshData(true)}
            disabled={refreshing}
            className="h-9 px-3.5 rounded-full bg-white border border-[var(--border-hairline)] hover:border-[var(--border-strong)] text-[12.5px] font-medium text-[var(--text-primary)] shadow-[0_1px_2px_rgba(15,23,42,0.02)] cursor-pointer disabled:opacity-60"
          >
            {refreshing ? "Refreshing..." : "Refresh"}
          </button>

          <Link
            href="/test-sender"
            className="h-9 px-4 rounded-full bg-[#eceef2] hover:bg-[#e2e5eb] text-[12.5px] font-medium text-[var(--text-primary)] inline-flex items-center gap-1.5 transition-colors"
          >
            <span>Test webhook</span>
            <span className="text-[15px] leading-none">+</span>
          </Link>
        </div>
      </div>

      {/* ==================================================================== */}
      {/* ROW 1: Zentra 8-col Blue Striped Pipeline + 4-col Striped Volume     */}
      {/* ==================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* LEFT (8 cols): Delivery Pipeline Funnel + Docked Quick Test Bar */}
        <section className="lg:col-span-8 fr-card p-5 sm:p-6 flex flex-col justify-between gap-4 overflow-hidden">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-[16px] font-medium tracking-[-0.015em] text-[var(--text-primary)]">
                Delivery Pipeline
              </h2>
            </div>
            <CardMenuButton href="/events" label="Open Event Inspector" />
          </div>

          {/* 5 Striped Cobalt-Blue Funnel Columns (exact Zentra look!) */}
          <div className="relative pt-2 pb-1">
            {/* Subtle horizontal background gridlines */}
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-16 bottom-0 flex flex-col justify-between">
              {[0, 1, 2, 3].map((line) => (
                <div key={line} className="w-full border-t border-dashed border-[#eef0f4]" />
              ))}
            </div>

            <div className="relative z-10 grid grid-cols-5 gap-2 sm:gap-3 items-end">
              {metrics.stages.map((stage, idx) => {
                const isSelected = idx === selectedStage;
                return (
                  <button
                    key={stage.label}
                    type="button"
                    onClick={() => setSelectedStage(idx)}
                    onMouseEnter={() => setSelectedStage(idx)}
                    className={`group text-left flex flex-col justify-between rounded-[14px] pt-2 px-1.5 transition-colors cursor-pointer ${
                      isSelected
                        ? "bg-gradient-to-b from-[#eff6ff] via-[#eff6ff]/40 to-transparent"
                        : "hover:bg-[#f8fafc]"
                    }`}
                  >
                    <div className="px-1.5 pb-4">
                      <div
                        className={`text-[11px] sm:text-[11.5px] truncate transition-colors ${
                          isSelected
                            ? "text-[#111318] font-medium"
                            : "text-[#8b92a1]"
                        }`}
                      >
                        {stage.label}
                      </div>
                      <div
                        className={`mt-0.5 text-[20px] sm:text-[24px] font-medium tracking-[-0.03em] tabular-nums transition-colors ${
                          isSelected ? "text-[#111318]" : "text-[#9ca3af]"
                        }`}
                      >
                        {stage.count}
                      </div>
                    </div>

                    {/* Bar + floating cap pill */}
                    <div className="h-[138px] flex flex-col justify-end items-center w-full">
                      <span
                        className={`w-7 h-1.5 rounded-full mb-1.5 transition-colors ${
                          isSelected ? "bg-[#2563eb]" : "bg-[#93c5fd]"
                        }`}
                      />
                      <div
                        className={`w-full rounded-t-[8px] transition-all duration-300 ${
                          isSelected ? "fr-funnel-active" : "fr-funnel-stripe opacity-85"
                        }`}
                        style={{ height: `${stage.heightPct}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Floating Zentra glass tooltip bar for active stage */}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-full bg-white/95 border border-[var(--border-hairline)] shadow-[var(--shadow-pill)] text-[12px]">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="w-2 h-2 rounded-full bg-[#2563eb]" />
                <span className="font-semibold text-[var(--text-primary)]">
                  {activeStage.count} {activeStage.short.toLowerCase()}
                </span>
                <span className="text-[var(--border-strong)]">|</span>
                <span className="text-[var(--text-secondary)]">
                  Share: <strong className="font-semibold text-[var(--text-primary)]">{activeStage.pct}%</strong>
                </span>
                <span className="text-[var(--border-strong)] hidden sm:inline">|</span>
                <span className="text-[var(--text-muted)] hidden sm:inline">{activeStage.note}</span>
              </div>
              <Link
                href={selectedStage === 4 ? "/dead-letters" : "/events"}
                className="text-[12px] font-semibold text-[#2563eb] hover:underline shrink-0"
              >
                Inspect →
              </Link>
            </div>
          </div>

          {/* Docked Frosted-Blue Quick Test Webhook Strip (Zentra bottom explorer bar) */}
          <div className="rounded-[18px] bg-gradient-to-r from-[#eef5ff] via-[#e7f0ff] to-[#eff6ff] border border-[#dbeafe] p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-1.5 text-[12px] font-medium text-[#1e3a8a]">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M12 2l2.4 7.2L22 12l-7.6 2.8L12 22l-2.4-7.2L2 12l7.6-2.8L12 2z" />
                </svg>
                <span>Quick test webhook — fire a signed event to your local simulator</span>
              </div>
              {endpoints.length > 1 && (
                <select
                  aria-label="Target endpoint"
                  value={selectedEndpointId}
                  onChange={(e) => setSelectedEndpointId(e.target.value)}
                  className="px-2.5 py-1 rounded-full bg-white border border-[#dbeafe] text-[11.5px] font-mono text-[#1e3a8a]"
                >
                  {endpoints.map((ep) => (
                    <option key={ep.id} value={ep.id}>
                      /{ep.slug}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="rounded-[14px] bg-white border border-[#dbeafe] shadow-[0_2px_10px_rgba(37,99,235,0.06)] px-3 py-2 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5 text-[12.5px] text-[var(--text-secondary)] min-w-0">
                <span className="hidden xl:inline">Send</span>
                {QUICK_PRESETS.map((preset) => {
                  const isPicked = preset.id === presetId;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setPresetId(preset.id)}
                      className={`px-2.5 py-1 rounded-[8px] font-mono text-[11.5px] font-medium transition-colors cursor-pointer ${
                        isPicked
                          ? "bg-[#fef3c7] text-[#92400e] border border-[#fcd34d]"
                          : "bg-[#f4f5f7] text-[#5a606e] hover:bg-[#eaecef] border border-transparent"
                      }`}
                    >
                      {preset.tag}
                    </button>
                  );
                })}
                <span className="hidden xl:inline text-[12px] text-[var(--text-muted)] truncate">
                  to /{activeEndpoint?.slug ?? "order-desk"}
                </span>
              </div>

              <ProgressButton
                type="button"
                busy={sending}
                busyLabel="Sending..."
                disabled={endpoints.length === 0}
                onClick={handleQuickSend}
                className="h-8 px-4 rounded-full bg-[#141518] hover:bg-[#27292f] text-white text-[12px] font-semibold shrink-0"
              >
                Send webhook →
              </ProgressButton>
            </div>

            {sendStatus && (
              <div className="fr-handoff-in px-3 py-2 rounded-[12px] bg-white/90 border border-[#dbeafe] flex flex-wrap items-center justify-between gap-2 text-[12px]">
                <div>
                  <span className="font-mono font-semibold text-[#111318] mr-2">
                    HTTP {formatHttpStatusWithWord(sendStatus.httpStatus)}
                  </span>
                  <span className="text-[var(--text-secondary)]">{sendStatus.message}</span>
                </div>
                {sendStatus.eventId && (
                  <Link
                    href={`/events?selected=${sendStatus.eventId}`}
                    className="font-semibold text-[#2563eb] hover:underline shrink-0"
                  >
                    Watch in inspector →
                  </Link>
                )}
              </div>
            )}
          </div>
        </section>

        {/* RIGHT (4 cols): Delivery Rate + 3 Zentra Striped Progress Bars */}
        <section className="lg:col-span-4 fr-card p-5 sm:p-6 flex flex-col justify-between gap-6">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[16px] font-medium tracking-[-0.015em] text-[var(--text-primary)]">
                Delivery Health
              </h2>
              <CardMenuButton href="/events" label="View all events" />
            </div>

            <div className="flex items-center gap-3.5 flex-wrap">
              <span className="text-[44px] sm:text-[48px] font-medium leading-none tracking-[-0.04em] tabular-nums text-[var(--text-primary)]">
                {metrics.deliveryRate}%
              </span>
              <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white border border-[var(--border-hairline)] shadow-[var(--shadow-pill)] text-[12px] font-semibold text-[#16a34a]">
                <span>▲</span>
                <span>{metrics.deliveredDeliveries} delivered</span>
              </span>
            </div>
          </div>

          <div className="border-t border-[var(--border-hairline)] pt-5 space-y-5">
            {/* Striped Bar 1: Delivered (Green) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[13px]">
                <span className="text-[var(--text-secondary)]">Delivered (2xx)</span>
                <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                  {metrics.deliveredDeliveries} jobs
                </span>
              </div>
              <div className="h-[11px] w-full rounded-full bg-[#f1f3f6] overflow-hidden p-[1px]">
                <div
                  className="h-full rounded-full fr-stripe-green transition-all duration-500"
                  style={{ width: `${deliveredPct}%` }}
                />
              </div>
            </div>

            {/* Striped Bar 2: Retrying / Queued (Cobalt Blue) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[13px]">
                <span className="text-[var(--text-secondary)]">Retrying / Queued</span>
                <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                  {stats.retrying} active
                </span>
              </div>
              <div className="h-[11px] w-full rounded-full bg-[#f1f3f6] overflow-hidden p-[1px]">
                <div
                  className="h-full rounded-full fr-stripe-blue transition-all duration-500"
                  style={{ width: `${retryingPct}%` }}
                />
              </div>
            </div>

            {/* Striped Bar 3: Dead Letters (Rose Pink) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[13px]">
                <span className="text-[var(--text-secondary)]">Dead Letters</span>
                <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                  {stats.deadLetterCount} parked
                </span>
              </div>
              <div className="h-[11px] w-full rounded-full bg-[#f1f3f6] overflow-hidden p-[1px]">
                <div
                  className="h-full rounded-full fr-stripe-pink transition-all duration-500"
                  style={{ width: `${failedPct}%` }}
                />
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* ==================================================================== */}
      {/* ROW 2: Zentra 3-col Pink Step Chart + 5-col Dot Matrices + 4-col Glass */}
      {/* ==================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* COL 1 (3 cols): Activity Pink Step-Line Chart */}
        <section className="lg:col-span-3 fr-card p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[15.5px] font-medium tracking-[-0.015em] text-[var(--text-primary)]">
              24h Activity
            </h2>
            <CardMenuButton href="/events" label="Inspect hourly traffic" />
          </div>

          <div className="relative pt-4">
            <div className="flex justify-center mb-1">
              <span className="px-2.5 py-0.5 rounded-full bg-white border border-[var(--border-hairline)] shadow-[0_2px_8px_rgba(15,23,42,0.06)] text-[11px] font-semibold text-[#111318] tabular-nums">
                Peak: {stepSeries.peak}
              </span>
            </div>

            <svg
              viewBox={`0 0 ${stepSvg.w} ${stepSvg.h}`}
              className="w-full h-[120px] overflow-visible"
              role="img"
              aria-label="Step-line chart of webhook delivery activity over the last 24 hours"
            >
              <defs>
                <linearGradient id="frPinkStepGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#ec4899" stopOpacity="0.24" />
                  <stop offset="100%" stopColor="#ec4899" stopOpacity="0.01" />
                </linearGradient>
              </defs>
              <path d={stepSvg.areaD} fill="url(#frPinkStepGrad)" />
              <path
                d={stepSvg.lineD}
                fill="none"
                stroke="#db2777"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              {stepSeries.peak > 0 && (
                <circle
                  cx={stepSvg.peakX}
                  cy={stepSvg.peakY}
                  r="3.5"
                  fill="#db2777"
                  stroke="#ffffff"
                  strokeWidth="2"
                />
              )}
            </svg>

            <div className="mt-2 flex items-center justify-between text-[11px] font-mono text-[var(--text-muted)]">
              <span>{stepSeries.startLabel}</span>
              <span>{stepSeries.mid1Label}</span>
              <span>{stepSeries.mid2Label}</span>
              <span>Now</span>
            </div>
          </div>
        </section>

        {/* COL 2 (5 cols): Two Stacked Dot-Matrix Metric Cards */}
        <div className="lg:col-span-5 flex flex-col gap-5 justify-between">
          {/* Top Dot-Matrix Card: Attempts (Green) */}
          <section className="fr-card p-5 flex-1 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[15.5px] font-medium tracking-[-0.015em] text-[var(--text-primary)]">
                Delivery Attempts
              </h2>
              <CardMenuButton href="/events" label="Inspect delivery attempts" />
            </div>

            <div className="flex items-end justify-between gap-4">
              <div className="text-[34px] font-medium leading-none tracking-[-0.04em] tabular-nums text-[var(--text-primary)]">
                {metrics.totalAttempts}
              </div>

              <DotMatrixSpark
                values={deliveryDots}
                tone="green"
                peakLabel={`Peak: ${Math.max(...deliveryDots)}`}
              />

              <div className="text-right shrink-0">
                <div className="text-[11px] text-[var(--text-muted)]">2xx succeeded</div>
                <div className="text-[15px] font-semibold tabular-nums text-[var(--text-primary)]">
                  +{metrics.deliveredDeliveries} ok
                </div>
              </div>
            </div>
          </section>

          {/* Bottom Dot-Matrix Card: Active Endpoints (Blue) */}
          <section className="fr-card p-5 flex-1 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[15.5px] font-medium tracking-[-0.015em] text-[var(--text-primary)]">
                Endpoints &amp; Routes
              </h2>
              <CardMenuButton href="/endpoints" label="Manage endpoints" />
            </div>

            <div className="flex items-end justify-between gap-4">
              <div className="text-[34px] font-medium leading-none tracking-[-0.04em] tabular-nums text-[var(--text-primary)]">
                {endpoints.length}
              </div>

              <DotMatrixSpark
                values={endpointDots}
                tone="blue"
                peakLabel={`${metrics.totalDestinations} routes`}
              />

              <div className="text-right shrink-0">
                <div className="text-[11px] text-[var(--text-muted)]">Active status</div>
                <div className="text-[15px] font-semibold tabular-nums text-[var(--text-primary)]">
                  {endpoints.filter((e) => e.active).length} live
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* COL 3 (4 cols): Luminous Glass Insights Card (exact Zentra aesthetic!) */}
        <section className="lg:col-span-4 rounded-[22px] fr-insights-glass text-white p-6 flex flex-col justify-between gap-6 relative overflow-hidden shadow-[0_14px_34px_-12px_rgba(15,23,42,0.28)]">
          {/* Subtle glass sheen highlight */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-12 -right-10 w-44 h-44 rounded-full bg-white/18 blur-2xl"
          />

          <div className="relative z-10 flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/18 border border-white/25 backdrop-blur-xs text-[12px] font-medium text-white">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M9 18h6" />
                <path d="M10 22h4" />
                <path d="M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z" />
              </svg>
              <span>Insights</span>
            </span>
            <button
              type="button"
              onClick={() => setInsightIdx((i) => (i + 1) % insights.length)}
              aria-label="Next workspace insight"
              className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 border border-white/20 flex items-center justify-center text-white text-[13px] cursor-pointer"
            >
              →
            </button>
          </div>

          <div key={insightIdx} className="fr-handoff-in relative z-10 space-y-2.5">
            <div className="text-[44px] font-medium leading-none tracking-[-0.04em] tabular-nums text-white">
              {activeInsight.stat}
            </div>
            <div className="text-[15.5px] font-medium leading-snug text-white">
              {activeInsight.headline}
            </div>
            <p className="text-[12.5px] leading-relaxed text-white/80">
              {activeInsight.body}
            </p>
            <div className="pt-1">
              <Link
                href={activeInsight.href}
                className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-white hover:underline"
              >
                {activeInsight.cta}
              </Link>
            </div>
          </div>

          {/* 3-segment Zentra bottom slide indicators */}
          <div className="relative z-10 flex items-center gap-2 pt-1">
            {insights.map((_, i) => (
              <button
                key={i}
                type="button"
                aria-label={`Show insight ${i + 1}`}
                onClick={() => setInsightIdx(i)}
                className={`h-1 flex-1 rounded-full transition-colors cursor-pointer ${
                  i === insightIdx ? "bg-white" : "bg-white/30 hover:bg-white/50"
                }`}
              />
            ))}
          </div>
        </section>
      </div>

      {/* ==================================================================== */}
      {/* ROW 3: Crisp Shopeers-Style Recent Events Table + Endpoints List     */}
      {/* ==================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <section className="lg:col-span-8 fr-card overflow-hidden">
          <div className="px-6 py-4 border-b border-[var(--border-hairline)] flex items-center justify-between gap-2">
            <div>
              <h2 className="text-[15.5px] font-medium tracking-[-0.015em] text-[var(--text-primary)]">
                Recent Webhook Events
              </h2>
            </div>
            <Link
              href="/events"
              className="text-[12.5px] font-medium text-[#2563eb] hover:underline"
            >
              Open inspector →
            </Link>
          </div>

          {events.length === 0 ? (
            <div className="p-6 text-[13.5px] text-[var(--text-secondary)]">
              No events recorded yet. Use the quick test bar above or open{" "}
              <Link href="/test-sender" className="text-[#2563eb] font-medium hover:underline">
                Test sender
              </Link>{" "}
              to fire a sample webhook.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="fr-table w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border-hairline)] bg-[#f8f9fb] text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
                    <th className="py-3 px-3">Event</th>
                    <th className="py-3 px-3 hidden xl:table-cell">Signature</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-3 text-right hidden sm:table-cell">Deliveries</th>
                    <th className="py-3 px-3 text-right">Time</th>
                    <th className="py-3 px-3 text-right hidden sm:table-cell">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)] text-[13px]">
                  {events.map((evt) => {
                    const deliveredCount = evt.deliveries.filter(
                      (d) => d.status === "DELIVERED"
                    ).length;
                    const eventType = extractEventType(evt.rawBody);
                    const httpCode = getLatestEventHttpCode(evt);
                    return (
                      <tr
                        key={evt.id}
                        className="hover:bg-[#f8f9fb] transition-colors"
                      >
                        <td className="py-3.5 px-3">
                          <Link
                            href={`/events?selected=${evt.id}`}
                            className="font-mono text-[12.5px] font-semibold text-[var(--text-primary)] hover:text-[#2563eb] block"
                          >
                            {eventType ?? evt.id.slice(0, 14)}
                          </Link>
                          <div className="font-mono text-[11px] text-[var(--text-muted)]">
                            /{evt.endpoint.slug} · {evt.id.slice(0, 10)}
                          </div>
                        </td>
                        <td className="py-3.5 px-3 hidden xl:table-cell">
                          <StatusBadge status={evt.signatureStatus} />
                        </td>
                        <td className="py-3.5 px-3">
                          <StatusBadge status={evt.status} code={httpCode} />
                        </td>
                        <td className="py-3.5 px-3 font-mono text-[12px] tabular-nums text-[var(--text-secondary)] whitespace-nowrap text-right hidden sm:table-cell">
                          {evt.deliveries.length === 0
                            ? "0 matched"
                            : `${deliveredCount}/${evt.deliveries.length} ok`}
                        </td>
                        <td className="py-3.5 px-3 font-mono text-[12px] tabular-nums text-[var(--text-muted)] whitespace-nowrap text-right">
                          {formatTimeHms(evt.receivedAt)}
                        </td>
                        <td className="py-3.5 px-3 text-right whitespace-nowrap hidden sm:table-cell">
                          <Link
                            href={`/events?selected=${evt.id}`}
                            className="px-3 py-1.5 rounded-full text-[12px] font-medium bg-[#f1f3f6] hover:bg-[#e5e8ee] text-[var(--text-primary)] transition-colors"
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

        {/* Right: Clean Inbound Endpoints Card */}
        <section className="lg:col-span-4 fr-card overflow-hidden">
          <div className="px-6 py-4 border-b border-[var(--border-hairline)] flex items-center justify-between">
            <h2 className="text-[15.5px] font-medium tracking-[-0.015em] text-[var(--text-primary)]">
              Inbound Endpoints
            </h2>
            <Link
              href="/endpoints"
              className="text-[12.5px] font-medium text-[#2563eb] hover:underline"
            >
              Manage →
            </Link>
          </div>
          <div className="p-3.5 space-y-2.5">
            {endpoints.length === 0 ? (
              <div className="p-3 text-[13px] text-[var(--text-secondary)]">
                No endpoints created yet.{" "}
                <Link href="/endpoints" className="text-[#2563eb] hover:underline">
                  Create one
                </Link>{" "}
                to start receiving webhooks.
              </div>
            ) : (
              endpoints.map((ep) => (
                <div
                  key={ep.id}
                  className="p-4 rounded-[16px] bg-[#f8f9fb] hover:bg-[#f1f3f6] border border-transparent hover:border-[var(--border-hairline)] flex items-start justify-between gap-2 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Link
                        href={`/endpoints/${ep.id}`}
                        className="text-[13.5px] font-semibold text-[var(--text-primary)] hover:text-[#2563eb] truncate"
                      >
                        {ep.name}
                      </Link>
                      <StatusBadge status={ep.active ? "ACTIVE" : "PAUSED"} />
                    </div>
                    <div className="mt-1 text-[11.5px] font-mono text-[var(--text-secondary)] truncate">
                      /api/ingest/{ep.slug}
                    </div>
                    <div className="mt-1.5 text-[12px] tabular-nums text-[var(--text-muted)]">
                      {ep.destinations.length} destination{ep.destinations.length === 1 ? "" : "s"} · {ep._count?.events ?? 0} event{(ep._count?.events ?? 0) === 1 ? "" : "s"}
                    </div>
                  </div>
                  <Link
                    href={`/endpoints/${ep.id}`}
                    className="px-3 py-1.5 rounded-full text-[12px] font-medium bg-white border border-[var(--border-hairline)] text-[var(--text-primary)] hover:border-[var(--border-strong)] shrink-0"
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
  );
}
