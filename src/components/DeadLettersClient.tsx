"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { AttemptRecord } from "@/lib/types";
import { ProgressButton } from "./controls/ProgressButton";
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

export function DeadLettersClient({
  initialItems,
}: {
  initialItems: DeadLetterItem[];
}) {
  const [items, setItems] = useState<DeadLetterItem[]>(initialItems);
  const [replayingId, setReplayingId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const reload = useCallback(async () => {
    const res = await fetch("/api/dead-letters", { cache: "no-store" });
    if (!res.ok) return;
    const data = await res.json();
    setItems(data.deadLetters);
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
      await reload();
    } catch {
      setBanner({ type: "err", text: "Network error while triggering replay." });
    } finally {
      setReplayingId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-[var(--text-primary)]">
            Dead Letter Queue
          </h1>
          <p className="text-xs text-[var(--text-secondary)] max-w-[65ch]">
            Deliveries that exhausted every automatic exponential-backoff retry. Replay any item once the downstream receiver recovers.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void reload()}
          className="px-2.5 py-1.5 text-xs font-mono bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] rounded-[var(--radius-control)] cursor-pointer"
        >
          Refresh
        </button>
      </div>

      {banner && (
        <div
          className={`px-3.5 py-2.5 text-xs border rounded-[var(--radius-panel)] ${
            banner.type === "ok"
              ? "bg-[var(--status-delivered-bg)] text-[var(--status-delivered)] border-[var(--status-delivered-border)]"
              : "bg-[var(--status-failed-bg)] text-[var(--status-failed)] border-[var(--status-failed-border)]"
          }`}
        >
          {banner.text}
        </div>
      )}

      {items.length === 0 ? (
        <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[var(--radius-panel)] p-6 text-xs text-[var(--text-secondary)] space-y-2">
          <div className="font-medium text-[var(--text-primary)]">No dead-letter deliveries in this workspace.</div>
          <div>
            Deliveries appear here only after exhausting all retry attempts. You can trigger a simulated dead-letter flow from{" "}
            <Link href="/test-sender" className="text-[var(--accent)] hover:text-[var(--accent-hover)] hover:underline">
              Test Sender
            </Link>{" "}
            using the Rush Order preset.
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const latestAttempt = item.attempts[0];
            return (
              <div
                key={item.id}
                className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[var(--radius-panel)] overflow-hidden"
              >
                <div className="px-4 py-3 bg-[var(--bg-raised)] border-b border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-semibold text-[var(--text-primary)]">
                        {item.destination.name}
                      </span>
                      <StatusBadge status={item.status} />
                      {item.destination.isSimulated && (
                        <span className="px-1.5 py-0.5 text-[10px] font-mono bg-[var(--status-retrying-bg)] text-[var(--status-retrying)] border border-[var(--status-retrying-border)] rounded-[var(--radius-chip)]">
                          LOCAL SIM
                        </span>
                      )}
                    </div>
                    <div className="mt-1 text-[11px] font-mono text-[var(--text-secondary)] break-all">
                      Endpoint: {item.event.endpoint.name} (/{item.event.endpoint.slug}) -&gt; {item.destination.url}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Link
                      href={`/events?selected=${item.eventId}`}
                      className="px-2.5 py-1.5 text-xs font-mono bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] rounded-[var(--radius-control)]"
                    >
                      Inspect Event
                    </Link>
                    <ProgressButton
                      type="button"
                      busy={replayingId === item.id}
                      busyLabel="Replaying..."
                      onClick={() => void handleReplay(item.id)}
                      className="px-3 py-1.5 text-xs font-medium bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--bg-canvas)] rounded-[var(--radius-control)]"
                    >
                      Replay Delivery
                    </ProgressButton>
                  </div>
                </div>

                <div className="p-4 grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
                  <div className="lg:col-span-5 space-y-1.5 font-mono text-[11px] break-all">
                    <div>
                      <span className="text-[var(--text-muted)]">DELIVERY ID: </span>
                      <span className="text-[var(--text-primary)]">{item.id}</span>
                    </div>
                    <div>
                      <span className="text-[var(--text-muted)]">EVENT ID: </span>
                      <span className="text-[var(--text-primary)]">{item.eventId}</span>
                    </div>
                    <div>
                      <span className="text-[var(--text-muted)]">ATTEMPTS: </span>
                      <span className="text-[var(--status-failed)] font-semibold">
                        {item.attemptCount}/{item.maxAttempts} exhausted
                      </span>
                    </div>
                    <div>
                      <span className="text-[var(--text-muted)]">LAST HTTP: </span>
                      <span className="text-[var(--status-failed)] font-semibold">
                        {item.lastStatusCode ?? "ERR"}
                      </span>
                    </div>
                    <div className="text-[var(--status-failed)]">
                      {item.lastError || "Exhausted max attempts."}
                    </div>
                  </div>

                  <div className="lg:col-span-7 space-y-2">
                    <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
                      PAYLOAD &amp; LAST ATTEMPT RESPONSE
                    </div>
                    <pre className="p-2.5 text-[11px] font-mono bg-[var(--bg-inset)] text-[var(--text-primary)] border border-[var(--border-hairline)] rounded-[var(--radius-control)] whitespace-pre-wrap break-all max-h-32">
                      {item.event.rawBody}
                    </pre>
                    {latestAttempt?.responseBodySnippet && (
                      <pre className="p-2.5 text-[11px] font-mono bg-[var(--status-failed-bg)] text-[var(--status-failed)] border border-[var(--status-failed-border)] rounded-[var(--radius-control)] whitespace-pre-wrap break-all max-h-24">
                        {latestAttempt.responseBodySnippet}
                      </pre>
                    )}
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
