"use client";

import { getStatusTone, getStatusWord, StatusTone } from "./statusHelpers";

const PILL_CLASSES: Record<StatusTone, string> = {
  delivered:
    "bg-[var(--status-delivered-bg)] text-[var(--status-delivered)] border-[var(--status-delivered-border)]",
  retrying:
    "bg-[var(--status-retrying-bg)] text-[var(--status-retrying)] border-[var(--status-retrying-border)]",
  failed:
    "bg-[var(--status-failed-bg)] text-[var(--status-failed)] border-[var(--status-failed-border)]",
  queued:
    "bg-[var(--status-queued-bg)] text-[var(--status-queued)] border-[var(--status-queued-border)]",
};

const DOT_CLASSES: Record<StatusTone, string> = {
  delivered: "bg-[var(--status-delivered)]",
  retrying: "bg-[var(--status-retrying)]",
  failed: "bg-[var(--status-failed)]",
  queued: "bg-[var(--status-queued)]",
};

export function StatusBadge({
  status,
  code,
}: {
  status: string;
  code?: number | string | null;
}) {
  const tone = getStatusTone(status);
  const word = getStatusWord(status);

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11.5px] font-semibold leading-none whitespace-nowrap ${PILL_CLASSES[tone]}`}
    >
      <span
        aria-hidden="true"
        className={`w-1.5 h-1.5 rounded-full shrink-0 ${DOT_CLASSES[tone]}`}
      />
      <span>{word}</span>
      {code !== undefined && code !== null && code !== "" && (
        <span className="font-mono tabular-nums opacity-80">{code}</span>
      )}
    </span>
  );
}
