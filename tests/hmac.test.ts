import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { signWebhookPayload, verifyWebhookSignature } from "@/lib/hmac";

describe("HMAC webhook verification", () => {
  const secret = "whsec_test_secret_value_1234";
  const body = JSON.stringify({ event: "order.placed", id: "NF-101" });

  it("verifies signed t=...,v1=... headers", () => {
    const header = signWebhookPayload(secret, body, 1734200000);
    expect(verifyWebhookSignature(secret, body, header)).toBe("VALID");
  });

  it("rejects tampered payloads or invalid signatures", () => {
    const header = signWebhookPayload(secret, body, 1734200000);
    expect(verifyWebhookSignature(secret, `${body} `, header)).toBe("INVALID");
    expect(verifyWebhookSignature("whsec_wrong", body, header)).toBe("INVALID");
    expect(verifyWebhookSignature(secret, body, "t=abc,v1=deadbeef")).toBe("INVALID");
  });

  it("verifies sha256=<hex> signatures and marks missing headers as UNSIGNED", () => {
    const digest = crypto.createHmac("sha256", secret).update(body, "utf8").digest("hex");
    expect(verifyWebhookSignature(secret, body, `sha256=${digest}`)).toBe("VALID");
    expect(verifyWebhookSignature(secret, body, null)).toBe("UNSIGNED");
    expect(verifyWebhookSignature(secret, body, "")).toBe("UNSIGNED");
  });
});
