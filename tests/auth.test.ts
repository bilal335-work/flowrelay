import { describe, expect, it } from "vitest";
import {
  createSessionToken,
  hashPassword,
  verifyPassword,
  verifySessionToken,
} from "@/lib/auth";

describe("Auth password hashing and session tokens", () => {
  it("hashes and verifies passwords with scrypt", () => {
    const hash = hashPassword("timber-yard-2026");
    expect(hash.startsWith("scrypt$")).toBe(true);
    expect(verifyPassword("timber-yard-2026", hash)).toBe(true);
    expect(verifyPassword("wrong-password", hash)).toBe(false);
  });

  it("creates and verifies signed session tokens and rejects tampering", () => {
    const token = createSessionToken({
      userId: "user_1",
      workspaceId: "ws_1",
      role: "OWNER",
    });

    const verified = verifySessionToken(token);
    expect(verified).not.toBeNull();
    expect(verified?.workspaceId).toBe("ws_1");
    expect(verified?.role).toBe("OWNER");

    const tampered = `${token.slice(0, -1)}${token.endsWith("a") ? "b" : "a"}`;
    expect(verifySessionToken(tampered)).toBeNull();
  });
});
