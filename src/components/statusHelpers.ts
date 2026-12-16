export type StatusTone = "delivered" | "retrying" | "failed" | "queued";

const STATUS_WORDS: Record<string, string> = {
  DELIVERED: "Delivered",
  VALID: "Valid",
  ACTIVE: "Active",
  RETRYING: "Retrying",
  QUEUED: "Queued",
  PENDING: "Pending",
  PROCESSING: "Processing",
  UNSIGNED: "Unsigned",
  PAUSED: "Paused",
  FILTERED: "Filtered",
  PARTIAL: "Partial",
  FAILED: "Failed",
  DEAD_LETTER: "Dead letter",
  INVALID: "Invalid",
  REJECTED: "Rejected",
  DEDUPLICATED: "Deduplicated",
};

const STATUS_TONES: Record<string, StatusTone> = {
  DELIVERED: "delivered",
  VALID: "delivered",
  ACTIVE: "delivered",
  RETRYING: "retrying",
  PARTIAL: "retrying",
  PROCESSING: "retrying",
  QUEUED: "queued",
  PENDING: "queued",
  UNSIGNED: "queued",
  PAUSED: "queued",
  FILTERED: "queued",
  DEDUPLICATED: "queued",
  FAILED: "failed",
  DEAD_LETTER: "failed",
  INVALID: "failed",
  REJECTED: "failed",
};

const HTTP_REASON_PHRASES: Record<number, string> = {
  200: "OK",
  201: "Created",
  202: "Accepted",
  204: "No Content",
  400: "Bad Request",
  401: "Unauthorized",
  403: "Forbidden",
  404: "Not Found",
  408: "Timeout",
  409: "Conflict",
  422: "Unprocessable",
  429: "Rate Limited",
  500: "Server Error",
  502: "Bad Gateway",
  503: "Unavailable",
  504: "Gateway Timeout",
};

export function getStatusTone(status: string): StatusTone {
  return STATUS_TONES[status.toUpperCase()] ?? "queued";
}

export function getStatusWord(status: string): string {
  const normalized = status.toUpperCase();
  if (STATUS_WORDS[normalized]) return STATUS_WORDS[normalized];
  const lower = normalized.replace(/_/g, " ").toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

export function getHttpReason(code: number | null | undefined): string {
  if (code === null || code === undefined) return "Failed";
  if (HTTP_REASON_PHRASES[code]) return HTTP_REASON_PHRASES[code];
  if (code >= 200 && code < 300) return "OK";
  if (code >= 300 && code < 400) return "Redirect";
  if (code >= 400 && code < 500) return "Client Error";
  if (code >= 500) return "Server Error";
  return "Unknown";
}

export function formatHttpStatusWithWord(code: number | null | undefined): string {
  if (code === null || code === undefined) return "ERR Failed";
  return `${code} ${getHttpReason(code)}`;
}

export function extractEventType(rawBody: string): string | null {
  try {
    const parsed = JSON.parse(rawBody) as unknown;
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      !Array.isArray(parsed) &&
      typeof (parsed as Record<string, unknown>).event === "string"
    ) {
      return (parsed as Record<string, unknown>).event as string;
    }
  } catch {
    // Ignore non-JSON bodies
  }
  return null;
}

export function formatTimeHms(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "--:--:--";
  return d.toLocaleTimeString([], {
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}
