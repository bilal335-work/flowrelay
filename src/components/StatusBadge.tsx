"use client";

import { getStatusTone, getStatusWord, StatusTone } from "./statusHelpers";

// Status reads as plain text with a small dot. No pill container.
const DOT_CLASSES: Record<StatusTone, string> = {
  delivered: "bg-[var(--status-delivered)]",
  retrying: "bg-[var(--status-retrying)]",
  failed: "bg-[var(--status-failed)]",
  queued: "bg-[var(--status-queued)]",
};

const TEXT_CLASSES: Record<StatusTone, string> = {
  delivered: "text-[var(--status-delivered)]",
  retrying: "text-[var(--status-retrying)]",
  failed: "text-[var(--status-failed)]",
  queued: "text-[var(--text-secondary)]",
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
      className={`inline-flex items-center gap-1.5 text-[12px] font-medium leading-none whitespace-nowrap ${TEXT_CLASSES[tone]}`}
    >
      <span
        aria-hidden="true"
        className={`w-1.5 h-1.5 rounded-full shrink-0 ${DOT_CLASSES[tone]}`}
      />
      <span>{word}</span>
      {code !== undefined && code !== null && code !== "" && (
        <span className="font-mono tabular-nums text-[var(--text-muted)]">{code}</span>
      )}
    </span>
  );
}
