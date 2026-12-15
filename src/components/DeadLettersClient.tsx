"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { AttemptRecord } from "@/lib/types";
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
          <h1 className="text-lg font-semibold tracking-tight text-[#16181d]">
            Dead Letter Queue
          </h1>
          <p className="text-xs text-[#535865]">
            Deliveries that exhausted every automatic exponential-backoff retry. Replay any item once the downstream receiver recovers.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void reload()}
          className="px-2.5 py-1.5 text-xs font-medium bg-[#ffffff] border border-[#dcdcd6] hover:border-[#c4c4bc] rounded-[3px] cursor-pointer"
        >
          Refresh
        </button>
      </div>

      {banner && (
        <div
          className={`px-3.5 py-2.5 text-xs border rounded-[4px] ${
            banner.type === "ok"
              ? "bg-[#f0fdf4] text-[#166534] border-[#bbf7d0]"
              : "bg-[#fef2f2] text-[#991b1b] border-[#fecaca]"
          }`}
        >
          {banner.text}
        </div>
      )}

      {items.length === 0 ? (
        <div className="bg-[#ffffff] border border-[#dcdcd6] rounded-[4px] p-6 text-xs text-[#535865] space-y-2">
          <div className="font-medium text-[#16181d]">No dead-letter deliveries in this workspace.</div>
          <div>
            Deliveries appear here only after exhausting all retry attempts. You can trigger a simulated dead-letter flow from{" "}
            <Link href="/test-sender" className="text-[#0f766e] hover:underline">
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
                className="bg-[#ffffff] border border-[#dcdcd6] rounded-[4px] overflow-hidden"
              >
                <div className="px-4 py-3 bg-[#f9f9f6] border-b border-[#dcdcd6] flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-semibold text-[#16181d]">
                        {item.destination.name}
                      </span>
                      <StatusBadge status={item.status} />
                      {item.destination.isSimulated && (
                        <span className="px-1.5 py-0.5 text-[10px] font-mono bg-[#fffbeb] text-[#92400e] border border-[#fde68a] rounded-[3px]">
                          LOCAL SIM
                        </span>
                      )}
                    </div>
                    <div className="mt-1 text-[11px] font-mono text-[#535865] break-all">
                      Endpoint: {item.event.endpoint.name} (/{item.event.endpoint.slug}) -&gt; {item.destination.url}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Link
                      href={`/events?selected=${item.eventId}`}
                      className="px-2.5 py-1.5 text-xs font-medium bg-[#ffffff] border border-[#dcdcd6] hover:border-[#c4c4bc] rounded-[3px]"
                    >
                      Inspect Event
                    </Link>
                    <button
                      type="button"
                      onClick={() => void handleReplay(item.id)}
                      disabled={replayingId === item.id}
                      className="px-3 py-1.5 text-xs font-medium bg-[#0f766e] hover:bg-[#0c625b] text-[#ffffff] rounded-[3px] cursor-pointer disabled:opacity-50"
                    >
                      {replayingId === item.id ? "Replaying..." : "Replay Delivery"}
                    </button>
                  </div>
                </div>

                <div className="p-4 grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
                  <div className="lg:col-span-5 space-y-1.5 font-mono text-[11px]">
                    <div>
                      <span className="text-[#707684]">DELIVERY ID: </span>
                      <span className="text-[#16181d]">{item.id}</span>
                    </div>
                    <div>
                      <span className="text-[#707684]">EVENT ID: </span>
                      <span className="text-[#16181d]">{item.eventId}</span>
                    </div>
                    <div>
                      <span className="text-[#707684]">ATTEMPTS: </span>
                      <span className="text-[#991b1b] font-semibold">
                        {item.attemptCount}/{item.maxAttempts} exhausted
                      </span>
                    </div>
                    <div>
                      <span className="text-[#707684]">LAST HTTP: </span>
                      <span className="text-[#991b1b] font-semibold">
                        {item.lastStatusCode ?? "ERR"}
                      </span>
                    </div>
                    <div className="text-[#991b1b]">
                      {item.lastError || "Exhausted max attempts."}
                    </div>
                  </div>

                  <div className="lg:col-span-7 space-y-2">
                    <div className="text-[11px] font-mono text-[#707684]">
                      PAYLOAD &amp; LAST ATTEMPT RESPONSE
                    </div>
                    <pre className="p-2.5 text-[11px] font-mono bg-[#f9f9f6] border border-[#dcdcd6] rounded-[3px] overflow-x-auto max-h-32">
                      {item.event.rawBody}
                    </pre>
                    {latestAttempt?.responseBodySnippet && (
                      <pre className="p-2.5 text-[11px] font-mono bg-[#fef2f2] text-[#991b1b] border border-[#fecaca] rounded-[3px] overflow-x-auto max-h-24">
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
