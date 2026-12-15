import crypto from "node:crypto";

export type SignatureStatus = "VALID" | "INVALID" | "UNSIGNED";

/**
 * Produce an HMAC-SHA256 signature header in `t=<unix>,v1=<hex>` format.
 */
export function signWebhookPayload(
  secret: string,
  rawBody: string,
  timestampSeconds: number = Math.floor(Date.now() / 1000)
): string {
  const signedContent = `${timestampSeconds}.${rawBody}`;
  const digest = crypto.createHmac("sha256", secret).update(signedContent, "utf8").digest("hex");
  return `t=${timestampSeconds},v1=${digest}`;
}

function timingSafeHexEquals(aHex: string, bHex: string): boolean {
  if (!/^[0-9a-f]+$/i.test(aHex) || !/^[0-9a-f]+$/i.test(bHex)) {
    return false;
  }
  const aBuf = Buffer.from(aHex.toLowerCase(), "hex");
  const bBuf = Buffer.from(bHex.toLowerCase(), "hex");
  if (aBuf.length === 0 || aBuf.length !== bBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(aBuf, bBuf);
}

/**
 * Verify an incoming webhook HMAC signature.
 * Supports:
 * - `t=<unix>,v1=<hex>` (signed over `<unix>.<rawBody>`)
 * - `sha256=<hex>` (signed over `<rawBody>`)
 */
export function verifyWebhookSignature(
  secret: string,
  rawBody: string,
  headerValue: string | null | undefined
): SignatureStatus {
  if (!headerValue || !headerValue.trim()) {
    return "UNSIGNED";
  }

  const trimmed = headerValue.trim();

  if (trimmed.startsWith("sha256=")) {
    const provided = trimmed.slice(7).trim();
    const expected = crypto.createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
    return timingSafeHexEquals(provided, expected) ? "VALID" : "INVALID";
  }

  const parts = trimmed.split(",").map((part) => part.trim());
  let timestamp: string | null = null;
  let signatureHex: string | null = null;

  for (const part of parts) {
    const eqIndex = part.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = part.slice(0, eqIndex).trim();
    const val = part.slice(eqIndex + 1).trim();
    if (key === "t") timestamp = val;
    if (key === "v1") signatureHex = val;
  }

  if (!timestamp || !signatureHex || !/^\d+$/.test(timestamp)) {
    return "INVALID";
  }

  const signedContent = `${timestamp}.${rawBody}`;
  const expected = crypto.createHmac("sha256", secret).update(signedContent, "utf8").digest("hex");
  return timingSafeHexEquals(signatureHex, expected) ? "VALID" : "INVALID";
}

export function generateSigningSecret(): string {
  return `whsec_${crypto.randomBytes(24).toString("hex")}`;
}
