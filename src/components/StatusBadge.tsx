"use client";

import { getStatusTone, getStatusWord, StatusTone } from "./statusHelpers";

const TONE_CLASSES: Record<
  StatusTone,
  { container: string; dot: string }
> = {
  delivered: {
    container:
      "bg-[var(--status-delivered-bg)] text-[var(--status-delivered)] border-[var(--status-delivered-border)]",
    dot: "bg-[var(--status-delivered)]",
  },
  retrying: {
    container:
      "bg-[var(--status-retrying-bg)] text-[var(--status-retrying)] border-[var(--status-retrying-border)]",
    dot: "bg-[var(--status-retrying)]",
  },
  failed: {
    container:
      "bg-[var(--status-failed-bg)] text-[var(--status-failed)] border-[var(--status-failed-border)]",
    dot: "bg-[var(--status-failed)]",
  },
  queued: {
    container:
      "bg-[var(--status-queued-bg)] text-[var(--status-queued)] border-[var(--status-queued-border)]",
    dot: "bg-[var(--status-queued)]",
  },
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
  const styles = TONE_CLASSES[tone];

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-1.5 py-0.5 text-[11px] font-medium leading-none border rounded-[var(--radius-chip)] whitespace-nowrap ${styles.container}`}
    >
      <span
        aria-hidden="true"
        className={`w-1.5 h-1.5 rounded-full shrink-0 ${styles.dot}`}
      />
      <span>{word}</span>
      {code !== undefined && code !== null && code !== "" && (
        <span className="font-mono tabular-nums opacity-90">{code}</span>
      )}
    </span>
  );
}
