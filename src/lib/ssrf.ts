import dns from "node:dns/promises";
import net from "node:net";

export const MAX_OUTBOUND_RESPONSE_BYTES = 64 * 1024; // 64 KB cap
export const DEFAULT_OUTBOUND_TIMEOUT_MS = 5000;

export type DnsLookupFn = (
  hostname: string
) => Promise<Array<{ address: string; family: number }>>;

export type SsrfValidationResult =
  | { ok: true; url: URL; resolvedIps: string[] }
  | { ok: false; reason: string };

export function isLocalDestinationsAllowed(): boolean {
  return process.env.ALLOW_LOCAL_DESTINATIONS === "true";
}

function parseIpv4ToInt(ip: string): number | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  let value = 0;
  for (const part of parts) {
    if (!/^\d+$/.test(part)) return null;
    const octet = Number(part);
    if (octet < 0 || octet > 255) return null;
    value = (value << 8) | octet;
  }
  return value >>> 0;
}

function inIpv4Cidr(ipInt: number, network: string, prefixLen: number): boolean {
  const netInt = parseIpv4ToInt(network);
  if (netInt === null) return false;
  const mask = prefixLen === 0 ? 0 : (~0 << (32 - prefixLen)) >>> 0;
  return (ipInt & mask) === (netInt & mask);
}

/**
 * Normalize IPv4-mapped IPv6 addresses (such as ::ffff:127.0.0.1 or ::ffff:7f00:1)
 * back to dotted IPv4 so IPv4 range checks apply consistently.
 */
function extractMappedIpv4(ipv6: string): string | null {
  const lower = ipv6.toLowerCase();
  if (!lower.startsWith("::ffff:")) return null;
  const tail = lower.slice(7);
  if (net.isIPv4(tail)) {
    return tail;
  }
  const hexMatch = /^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(tail);
  if (hexMatch) {
    const high = parseInt(hexMatch[1], 16);
    const low = parseInt(hexMatch[2], 16);
    return `${(high >> 8) & 0xff}.${high & 0xff}.${(low >> 8) & 0xff}.${low & 0xff}`;
  }
  return null;
}

export function classifyIpBlockReason(ipRaw: string, allowLocal: boolean): string | null {
  const ip = ipRaw.trim().replace(/^\[|\]$/g, "");
  const version = net.isIP(ip);

  if (version === 0) {
    return `Invalid IP address: ${ipRaw}`;
  }

  if (version === 6) {
    const mapped = extractMappedIpv4(ip);
    if (mapped) {
      return classifyIpBlockReason(mapped, allowLocal);
    }

    const lower = ip.toLowerCase();
    // :: or 0:0:0:0:0:0:0:0 (unspecified)
    if (lower === "::" || /^0+(:0+){7}$/.test(lower)) {
      return "Unspecified IPv6 address (::) is blocked.";
    }
    // ::1 loopback
    if (lower === "::1" || /^0+(:0+){6}:0*1$/.test(lower)) {
      return allowLocal ? null : "Loopback IPv6 address (::1) is blocked.";
    }
    // Link-local fe80::/10 (fe80 - febf)
    const firstHextet = parseInt(lower.split(":")[0] || "0", 16);
    if (firstHextet >= 0xfe80 && firstHextet <= 0xfebf) {
      return "Link-local IPv6 addresses (fe80::/10) are blocked.";
    }
    // Unique local fc00::/7 (fc00 - fdff)
    if (firstHextet >= 0xfc00 && firstHextet <= 0xfdff) {
      return "Private IPv6 unique local addresses (fc00::/7) are blocked.";
    }
    // Multicast ff00::/8
    if (firstHextet >= 0xff00) {
      return "Multicast IPv6 addresses (ff00::/8) are blocked.";
    }
    return null;
  }

  const ipInt = parseIpv4ToInt(ip);
  if (ipInt === null) {
    return `Invalid IPv4 address: ${ipRaw}`;
  }

  if (inIpv4Cidr(ipInt, "127.0.0.0", 8)) {
    return allowLocal ? null : "Loopback IPv4 addresses (127.0.0.0/8) are blocked.";
  }
  if (inIpv4Cidr(ipInt, "169.254.0.0", 16)) {
    return "Link-local and cloud metadata addresses (169.254.0.0/16) are blocked.";
  }
  if (inIpv4Cidr(ipInt, "0.0.0.0", 8)) {
    return "Unspecified addresses (0.0.0.0/8) are blocked.";
  }
  if (inIpv4Cidr(ipInt, "10.0.0.0", 8)) {
    return "Private network addresses (10.0.0.0/8) are blocked.";
  }
  if (inIpv4Cidr(ipInt, "172.16.0.0", 12)) {
    return "Private network addresses (172.16.0.0/12) are blocked.";
  }
  if (inIpv4Cidr(ipInt, "192.168.0.0", 16)) {
    return "Private network addresses (192.168.0.0/16) are blocked.";
  }
  if (inIpv4Cidr(ipInt, "100.64.0.0", 10)) {
    return "Shared CGNAT addresses (100.64.0.0/10) are blocked.";
  }
  if (
    inIpv4Cidr(ipInt, "192.0.0.0", 24) ||
    inIpv4Cidr(ipInt, "192.0.2.0", 24) ||
    inIpv4Cidr(ipInt, "198.18.0.0", 15) ||
    inIpv4Cidr(ipInt, "198.51.100.0", 24) ||
    inIpv4Cidr(ipInt, "203.0.113.0", 24)
  ) {
    return "Reserved documentation/benchmark IPv4 ranges are blocked.";
  }
  if (inIpv4Cidr(ipInt, "224.0.0.0", 4)) {
    return "Multicast and reserved IPv4 addresses (224.0.0.0/4) are blocked.";
  }

  return null;
}

const defaultLookup: DnsLookupFn = async (hostname: string) => {
  return dns.lookup(hostname, { all: true });
};

export async function validateDestinationUrl(
  rawUrl: string,
  options?: { allowLocal?: boolean; lookupFn?: DnsLookupFn }
): Promise<SsrfValidationResult> {
  const allowLocal = options?.allowLocal ?? isLocalDestinationsAllowed();
  const lookupFn = options?.lookupFn ?? defaultLookup;

  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { ok: false, reason: "Destination URL is not a valid URL." };
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return { ok: false, reason: "Only http and https destination URLs are allowed." };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, reason: "Destination URLs cannot include embedded credentials." };
  }

  const hostname = parsed.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (!hostname) {
    return { ok: false, reason: "Destination URL is missing a hostname." };
  }

  if (
    (hostname === "localhost" || hostname.endsWith(".localhost")) &&
    !allowLocal
  ) {
    return {
      ok: false,
      reason: "Loopback hostnames like localhost are blocked unless ALLOW_LOCAL_DESTINATIONS=true.",
    };
  }

  // Literal IP hostname check
  if (net.isIP(hostname) !== 0) {
    const blockReason = classifyIpBlockReason(hostname, allowLocal);
    if (blockReason) {
      return { ok: false, reason: blockReason };
    }
    return { ok: true, url: parsed, resolvedIps: [hostname] };
  }

  // Resolve DNS records so domains pointing at private or metadata IPs cannot bypass the guard.
  let records: Array<{ address: string; family: number }>;
  try {
    records = await lookupFn(hostname);
  } catch {
    return { ok: false, reason: `Could not resolve hostname "${hostname}".` };
  }

  if (!records || records.length === 0) {
    return { ok: false, reason: `Hostname "${hostname}" did not resolve to any IP address.` };
  }

  const resolvedIps: string[] = [];
  for (const record of records) {
    const blockReason = classifyIpBlockReason(record.address, allowLocal);
    if (blockReason) {
      return {
        ok: false,
        reason: `Hostname "${hostname}" resolved to blocked IP ${record.address}: ${blockReason}`,
      };
    }
    resolvedIps.push(record.address);
  }

  return { ok: true, url: parsed, resolvedIps };
}

export async function readCappedResponseBody(
  response: Response,
  maxBytes: number = MAX_OUTBOUND_RESPONSE_BYTES
): Promise<{ text: string; truncated: boolean }> {
  if (!response.body) {
    return { text: "", truncated: false };
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  let truncated = false;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;

      if (totalBytes + value.byteLength > maxBytes) {
        const remaining = maxBytes - totalBytes;
        if (remaining > 0) {
          chunks.push(value.subarray(0, remaining));
          totalBytes += remaining;
        }
        truncated = true;
        await reader.cancel().catch(() => {});
        break;
      }

      chunks.push(value);
      totalBytes += value.byteLength;
    }
  } finally {
    reader.releaseLock();
  }

  const merged = Buffer.concat(chunks);
  const decoded = merged.toString("utf8");
  return {
    text: truncated ? `${decoded}\n...[truncated at ${maxBytes} bytes]` : decoded,
    truncated,
  };
}

export interface SafeDispatchResult {
  ok: boolean;
  statusCode: number | null;
  responseSnippet: string;
  durationMs: number;
  errorMessage: string | null;
}

export async function safeOutboundPost(params: {
  url: string;
  headers: Record<string, string>;
  body: string;
  timeoutMs?: number;
  maxResponseBytes?: number;
  allowLocal?: boolean;
  lookupFn?: DnsLookupFn;
  fetchImpl?: typeof fetch;
}): Promise<SafeDispatchResult> {
  const startedAt = Date.now();
  const validation = await validateDestinationUrl(params.url, {
    allowLocal: params.allowLocal,
    lookupFn: params.lookupFn,
  });

  if (!validation.ok) {
    return {
      ok: false,
      statusCode: null,
      responseSnippet: "",
      durationMs: Date.now() - startedAt,
      errorMessage: `SSRF guard blocked request: ${validation.reason}`,
    };
  }

  const timeoutMs = Math.min(Math.max(params.timeoutMs ?? DEFAULT_OUTBOUND_TIMEOUT_MS, 500), 15000);
  const maxBytes = params.maxResponseBytes ?? MAX_OUTBOUND_RESPONSE_BYTES;
  const fetchFn = params.fetchImpl ?? fetch;

  try {
    const response = await fetchFn(validation.url.toString(), {
      method: "POST",
      headers: params.headers,
      body: params.body,
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
    });

    // Reject HTTP redirects instead of following them to avoid redirect-based SSRF.
    if (response.status >= 300 && response.status < 400) {
      return {
        ok: false,
        statusCode: response.status,
        responseSnippet: "",
        durationMs: Date.now() - startedAt,
        errorMessage: `Destination returned redirect HTTP ${response.status}; redirects are blocked for safety.`,
      };
    }

    const { text } = await readCappedResponseBody(response, maxBytes);
    const durationMs = Date.now() - startedAt;

    if (response.status >= 200 && response.status < 300) {
      return {
        ok: true,
        statusCode: response.status,
        responseSnippet: text,
        durationMs,
        errorMessage: null,
      };
    }

    return {
      ok: false,
      statusCode: response.status,
      responseSnippet: text,
      durationMs,
      errorMessage: `Destination responded with HTTP ${response.status}.`,
    };
  } catch (err) {
    const durationMs = Date.now() - startedAt;
    const message =
      err instanceof Error
        ? err.name === "TimeoutError" || err.name === "AbortError"
          ? `Request timed out after ${timeoutMs}ms.`
          : err.message
        : "Unknown outbound request error.";
    return {
      ok: false,
      statusCode: null,
      responseSnippet: "",
      durationMs,
      errorMessage: message,
    };
  }
}
