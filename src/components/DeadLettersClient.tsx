"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { AttemptRecord } from "@/lib/types";
import { ProgressButton } from "./controls/ProgressButton";
import { Logo } from "./Logo";
import { StatusBadge } from "./StatusBadge";

export interface DeadLetterItem {
  id: string;
  eventId: string;
  idempotencyKey: string;
  status: string;
  attemptCount: number;
  maxAttempts: number;
  lastStatusCode: number | null;
  lastError: string | null;
  updatedAt: string;
  destination: {
    id: string;
    name: string;
    url: string;
    isSimulated: boolean;
  };
  event: {
    id: string;
    rawBody: string;
    signatureStatus: string;
    receivedAt: string;
    endpoint: {
      id: string;
      name: string;
      slug: string;
    };
  };
  attempts: AttemptRecord[];
}

function prettyJson(raw: string): string {
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

export function DeadLettersClient({
  initialItems,
}: {
  initialItems: DeadLetterItem[];
}) {
  const router = useRouter();
  const [items, setItems] = useState<DeadLetterItem[]>(initialItems);
  const [replayingId, setReplayingId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [banner, setBanner] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const reload = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true);
    try {
      const res = await fetch("/api/dead-letters", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setItems(data.deadLetters);
    } finally {
      if (manual) setRefreshing(false);
    }
  }, []);

  async function handleReplay(deliveryId: string) {
    setReplayingId(deliveryId);
    setBanner(null);
    try {
      const res = await fetch(`/api/deliveries/${deliveryId}/replay`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner({ type: "err", text: data.error || "Replay failed." });
      } else {
        setBanner({
          type: data.status === "DELIVERED" ? "ok" : "err",
          text: data.message || "Replay completed.",
        });
      }
      await reload(false);
      router.refresh();
    } catch {
      setBanner({ type: "err", text: "Network error while triggering replay." });
    } finally {
      setReplayingId(null);
    }
  }

  const affectedDestinations = new Set(items.map((i) => i.destination.id)).size;

  return (
    <div className="space-y-5">
      {/* Zentra Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <h1 className="text-[32px] sm:text-[36px] font-medium leading-none tracking-[-0.03em] text-[var(--text-primary)]">
            Dead letters
          </h1>
          <span className="h-7 px-3 rounded-full bg-white border border-[var(--border-hairline)] shadow-[0_1px_2px_rgba(15,23,42,0.03)] inline-flex items-center text-[12px] font-mono tabular-nums text-[#e11d48]">
            {items.length} parked
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void reload(true)}
            disabled={refreshing}
            className="h-9 px-4 rounded-full bg-white border border-[var(--border-hairline)] hover:border-[var(--border-strong)] text-[12.5px] font-medium text-[var(--text-primary)] cursor-pointer disabled:opacity-60"
          >
            {refreshing ? "Refreshing..." : "Refresh"}
          </button>
          <Link
            href="/test-sender"
            className="h-9 px-4 rounded-full bg-[#eceef2] hover:bg-[#e2e5eb] text-[12.5px] font-medium text-[var(--text-primary)] inline-flex items-center gap-1.5"
          >
            <span>Trigger rush test</span>
            <span>+</span>
          </Link>
        </div>
      </div>

      {/* Zentra 3-card Top Summary Row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="fr-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-medium text-[var(--text-secondary)]">Parked in Queue</span>
            <span className="w-2 h-2 rounded-full bg-[#e11d48]" />
          </div>
          <div className="text-[36px] font-medium leading-none tracking-[-0.04em] tabular-nums text-[var(--text-primary)]">
            {items.length}
          </div>
          <div className="h-[9px] w-full rounded-full bg-[#f1f3f6] overflow-hidden p-[1px]">
            <div
              className="h-full rounded-full fr-stripe-pink transition-all duration-500"
              style={{ width: items.length > 0 ? "68%" : "8%" }}
            />
          </div>
        </div>

        <div className="fr-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-medium text-[var(--text-secondary)]">Affected Receivers</span>
            <span className="w-2 h-2 rounded-full bg-[#2563eb]" />
          </div>
          <div className="text-[36px] font-medium leading-none tracking-[-0.04em] tabular-nums text-[var(--text-primary)]">
            {affectedDestinations}
          </div>
          <div className="h-[9px] w-full rounded-full bg-[#f1f3f6] overflow-hidden p-[1px]">
            <div
              className="h-full rounded-full fr-stripe-blue transition-all duration-500"
              style={{ width: affectedDestinations > 0 ? "45%" : "8%" }}
            />
          </div>
        </div>

        <div className="fr-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-medium text-[var(--text-secondary)]">Replay Policy</span>
            <span className="w-2 h-2 rounded-full bg-[#16a34a]" />
          </div>
          <div className="text-[20px] font-medium leading-tight tracking-[-0.02em] text-[var(--text-primary)]">
            Preserves audit trail
          </div>
          <p className="text-[12.5px] text-[var(--text-muted)] m-0">
            Replaying stamps X-FlowRelay-Replay: true and keeps all prior failure rows intact.
          </p>
        </div>
      </div>

      {banner && (
        <div
          className={`fr-handoff-in px-4 py-3 text-[13px] font-medium rounded-[16px] border ${
            banner.type === "ok"
              ? "bg-[#ecfdf3] border-[#bbf7d0] text-[#15803d]"
              : "bg-[#fff1f2] border-[#fecdd3] text-[#e11d48]"
          }`}
        >
          {banner.text}
        </div>
      )}

      {items.length === 0 ? (
        <div className="fr-card p-10 text-center space-y-3">
          <div className="flex justify-center">
            <Logo size={38} className="rounded-[11px] shadow-[0_8px_20px_-6px_rgba(37,99,235,0.45)]" />
          </div>
          <div className="text-[17px] font-medium text-[var(--text-primary)]">
            Dead letter queue is clear
          </div>
          <p className="text-[13.5px] text-[var(--text-secondary)] max-w-[46ch] mx-auto">
            Deliveries appear here only after exhausting all exponential-backoff retries. Fire the Rush Order preset in{" "}
            <Link href="/test-sender" className="text-[#2563eb] font-medium hover:underline">
              Test sender →
            </Link>{" "}
            to simulate a 502 recovery flow.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((item) => {
            const latestAttempt = item.attempts[0];
            return (
              <div key={item.id} className="fr-card overflow-hidden">
                <div className="px-6 py-4 border-b border-[var(--border-hairline)] bg-gradient-to-r from-[#fff1f2]/80 via-[#fff7f8] to-white flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="text-[15px] font-semibold text-[var(--text-primary)]">
                        {item.destination.name}
                      </span>
                      <StatusBadge status={item.status} code={item.lastStatusCode} />
                    </div>
                    <div className="text-[12px] font-mono text-[var(--text-secondary)] break-all">
                      {item.event.endpoint.name} (/{item.event.endpoint.slug}) → {item.destination.url}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Link
                      href={`/events?selected=${item.eventId}`}
                      className="h-9 px-4 rounded-full bg-white border border-[var(--border-hairline)] hover:border-[var(--border-strong)] text-[12.5px] font-medium text-[var(--text-primary)] inline-flex items-center"
                    >
                      Inspect event
                    </Link>
                    <ProgressButton
                      type="button"
                      busy={replayingId === item.id}
                      busyLabel="Replaying..."
                      onClick={() => void handleReplay(item.id)}
                      className="h-9 px-4 rounded-full text-[12.5px] font-semibold bg-[#141518] hover:bg-[#27292f] text-white"
                    >
                      Replay delivery →
                    </ProgressButton>
                  </div>
                </div>

                <div className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-5 text-[12.5px]">
                  <div className="lg:col-span-4 space-y-2.5">
                    <div className="p-4 rounded-[16px] bg-[#f8f9fb] border border-[var(--border-hairline)] space-y-2 font-mono text-[11.5px] break-all">
                      <div className="flex justify-between gap-2">
                        <span className="text-[var(--text-muted)]">Attempts</span>
                        <span className="text-[#e11d48] font-semibold">
                          {item.attemptCount}/{item.maxAttempts} exhausted
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-[var(--text-muted)]">Last HTTP</span>
                        <span className="text-[#e11d48] font-semibold">
                          {item.lastStatusCode ?? "ERR"}
                        </span>
                      </div>
                      <div className="pt-2 border-t border-[var(--border-hairline)]">
                        <span className="text-[var(--text-muted)] block mb-0.5">Delivery ID</span>
                        <span className="text-[var(--text-primary)]">{item.id}</span>
                      </div>
                      <div>
                        <span className="text-[var(--text-muted)] block mb-0.5">Event ID</span>
                        <span className="text-[var(--text-primary)]">{item.eventId}</span>
                      </div>
                    </div>

                    <div className="px-4 py-2.5 rounded-[14px] bg-[#fff1f2] border border-[#fecdd3] text-[#e11d48] text-[12px] font-medium">
                      {item.lastError || "Exhausted max attempts."}
                    </div>
                  </div>

                  <div className="lg:col-span-8 grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="rounded-[16px] border border-[var(--border-hairline)] overflow-hidden flex flex-col">
                      <div className="px-4 py-2.5 bg-[#f8f9fb] border-b border-[var(--border-hairline)] text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
                        Original Payload
                      </div>
                      <pre
                        data-lenis-prevent
                        className="p-3.5 text-[11.5px] font-mono bg-white text-[var(--text-primary)] whitespace-pre-wrap break-words max-h-44 overflow-auto flex-1 m-0"
                      >
                        {prettyJson(item.event.rawBody)}
                      </pre>
                    </div>

                    <div className="rounded-[16px] border border-[#fecdd3] overflow-hidden flex flex-col">
                      <div className="px-4 py-2.5 bg-[#fff1f2]/70 border-b border-[#fecdd3] text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#e11d48]">
                        Last Receiver Response
                      </div>
                      <pre
                        data-lenis-prevent
                        className="p-3.5 text-[11.5px] font-mono bg-[#fffafa] text-[#be123c] whitespace-pre-wrap break-words max-h-44 overflow-auto flex-1 m-0"
                      >
                        {latestAttempt?.responseBodySnippet
                          ? prettyJson(latestAttempt.responseBodySnippet)
                          : item.lastError || "No response body captured."}
                      </pre>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
