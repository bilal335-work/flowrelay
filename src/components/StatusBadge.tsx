"use client";

const STATUS_STYLES: Record<string, string> = {
  DELIVERED: "bg-[#10241a] text-[#4ade80] border-[#1f4d2e]",
  VALID: "bg-[#10241a] text-[#4ade80] border-[#1f4d2e]",
  ACTIVE: "bg-[#10241a] text-[#4ade80] border-[#1f4d2e]",
  RETRYING: "bg-[#2a2110] text-[#fbbf24] border-[#57451a]",
  QUEUED: "bg-[#2a2110] text-[#fbbf24] border-[#57451a]",
  PENDING: "bg-[#2a2110] text-[#fbbf24] border-[#57451a]",
  PROCESSING: "bg-[#12202f] text-[#60a5fa] border-[#24425e]",
  UNSIGNED: "bg-[#171a17] text-[#9aa294] border-[#343a34]",
  PAUSED: "bg-[#171a17] text-[#9aa294] border-[#343a34]",
  FILTERED: "bg-[#171a17] text-[#9aa294] border-[#343a34]",
  PARTIAL: "bg-[#2b1c10] text-[#fb923c] border-[#5c3a1e]",
  FAILED: "bg-[#2b1414] text-[#f87171] border-[#5c2424]",
  DEAD_LETTER: "bg-[#2b1414] text-[#f87171] border-[#5c2424]",
  INVALID: "bg-[#2b1414] text-[#f87171] border-[#5c2424]",
  REJECTED: "bg-[#2b1414] text-[#f87171] border-[#5c2424]",
};

export function StatusBadge({ status }: { status: string }) {
  const normalized = status.toUpperCase();
  const style =
    STATUS_STYLES[normalized] ?? "bg-[#171a17] text-[#9aa294] border-[#343a34]";

  return (
    <span
      className={`inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono font-medium tracking-tight border rounded-[2px] whitespace-nowrap ${style}`}
    >
      {normalized}
    </span>
  );
}
