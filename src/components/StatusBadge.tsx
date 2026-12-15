"use client";

const STATUS_STYLES: Record<string, string> = {
  DELIVERED: "bg-[#f0fdf4] text-[#166534] border-[#bbf7d0]",
  VALID: "bg-[#f0fdf4] text-[#166534] border-[#bbf7d0]",
  ACTIVE: "bg-[#f0fdf4] text-[#166534] border-[#bbf7d0]",
  RETRYING: "bg-[#fffbeb] text-[#92400e] border-[#fde68a]",
  QUEUED: "bg-[#fffbeb] text-[#92400e] border-[#fde68a]",
  PENDING: "bg-[#fffbeb] text-[#92400e] border-[#fde68a]",
  PROCESSING: "bg-[#eff6ff] text-[#1d4ed8] border-[#bfdbfe]",
  UNSIGNED: "bg-[#f8fafc] text-[#475569] border-[#cbd5e1]",
  PAUSED: "bg-[#f8fafc] text-[#475569] border-[#cbd5e1]",
  FILTERED: "bg-[#f3f4f6] text-[#374151] border-[#d1d5db]",
  PARTIAL: "bg-[#fff7ed] text-[#9a3412] border-[#fed7aa]",
  FAILED: "bg-[#fef2f2] text-[#991b1b] border-[#fecaca]",
  DEAD_LETTER: "bg-[#fef2f2] text-[#991b1b] border-[#fecaca]",
  INVALID: "bg-[#fef2f2] text-[#991b1b] border-[#fecaca]",
  REJECTED: "bg-[#fef2f2] text-[#991b1b] border-[#fecaca]",
};

export function StatusBadge({ status }: { status: string }) {
  const normalized = status.toUpperCase();
  const style =
    STATUS_STYLES[normalized] ?? "bg-[#f3f4f6] text-[#374151] border-[#d1d5db]";

  return (
    <span
      className={`inline-flex items-center px-1.5 py-0.5 text-[11px] font-mono font-medium tracking-tight border rounded-[3px] whitespace-nowrap ${style}`}
    >
      {normalized}
    </span>
  );
}
