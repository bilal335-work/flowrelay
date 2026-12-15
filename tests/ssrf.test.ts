import { describe, expect, it } from "vitest";
import {
  classifyIpBlockReason,
  safeOutboundPost,
  validateDestinationUrl,
} from "@/lib/ssrf";

const publicLookup = async () => [{ address: "93.184.216.34", family: 4 }];

describe("SSRF guard", () => {
  it("blocks non-http protocols and embedded credentials", async () => {
    const fileRes = await validateDestinationUrl("file:///etc/passwd", {
      allowLocal: false,
      lookupFn: publicLookup,
    });
    expect(fileRes.ok).toBe(false);

    const credRes = await validateDestinationUrl("https://admin:secret@hooks.example.com/in", {
      allowLocal: false,
      lookupFn: publicLookup,
    });
    expect(credRes.ok).toBe(false);
  });

  it("blocks loopback addresses by default and allows them only when allowLocal is true", async () => {
    const blockedUrls = [
      "http://127.0.0.1:3000/api/demo/receivers/ledger",
      "http://127.0.1.9:8080/hook",
      "http://localhost:3000/hook",
      "http://[::1]:3000/hook",
      "http://[::ffff:127.0.0.1]:3000/hook",
    ];

    for (const url of blockedUrls) {
      const res = await validateDestinationUrl(url, { allowLocal: false });
      expect(res.ok, `Expected ${url} to be blocked`).toBe(false);
    }

    const allowedLocal = await validateDestinationUrl(
      "http://127.0.0.1:3000/api/demo/receivers/ledger",
      { allowLocal: true }
    );
    expect(allowedLocal.ok).toBe(true);

    const allowedIpv6Local = await validateDestinationUrl("http://[::1]:3000/hook", {
      allowLocal: true,
    });
    expect(allowedIpv6Local.ok).toBe(true);
  });

  it("always blocks private RFC1918, link-local, metadata, and ULA ranges even with allowLocal=true", async () => {
    const alwaysBlocked = [
      "http://169.254.169.254/latest/meta-data/",
      "http://10.0.0.12/internal",
      "http://172.16.4.8/webhook",
      "http://192.168.1.25/hook",
      "http://100.64.10.2/hook",
      "http://[fe80::1]/meta",
      "http://[fc00::1]/internal",
      "http://[::ffff:169.254.169.254]/latest/meta-data/",
      "http://0.0.0.0:3000/hook",
    ];

    for (const url of alwaysBlocked) {
      const res = await validateDestinationUrl(url, { allowLocal: true });
      expect(res.ok, `Expected ${url} to stay blocked even in local dev mode`).toBe(false);
    }
  });

  it("blocks hostnames that resolve via DNS to private or metadata IPs", async () => {
    const res = await validateDestinationUrl("https://rebind.partner.test/hook", {
      allowLocal: true,
      lookupFn: async () => [{ address: "169.254.169.254", family: 4 }],
    });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.reason).toContain("169.254.169.254");
    }

    const privateDns = await validateDestinationUrl("https://intranet.partner.test/hook", {
      allowLocal: true,
      lookupFn: async () => [{ address: "10.12.0.4", family: 4 }],
    });
    expect(privateDns.ok).toBe(false);
  });

  it("allows public hostnames resolving to public IPs", async () => {
    const res = await validateDestinationUrl("https://hooks.partner.test/orders", {
      allowLocal: false,
      lookupFn: publicLookup,
    });
    expect(res.ok).toBe(true);
  });

  it("blocks redirects and caps large outbound response bodies", async () => {
    const redirectResult = await safeOutboundPost({
      url: "https://hooks.partner.test/redirect",
      headers: { "Content-Type": "application/json" },
      body: "{}",
      lookupFn: publicLookup,
      fetchImpl: async () =>
        new Response(null, {
          status: 302,
          headers: { location: "http://169.254.169.254/latest/meta-data/" },
        }),
    });
    expect(redirectResult.ok).toBe(false);
    expect(redirectResult.errorMessage).toContain("redirects are blocked");

    const hugeBody = "x".repeat(400);
    const cappedResult = await safeOutboundPost({
      url: "https://hooks.partner.test/large",
      headers: { "Content-Type": "application/json" },
      body: "{}",
      maxResponseBytes: 100,
      lookupFn: publicLookup,
      fetchImpl: async () => new Response(hugeBody, { status: 200 }),
    });
    expect(cappedResult.ok).toBe(true);
    expect(cappedResult.responseSnippet).toContain("truncated at 100 bytes");
  });

  it("handles IPv4-mapped hex IPv6 addresses", () => {
    expect(classifyIpBlockReason("::ffff:7f00:1", false)).not.toBeNull();
    expect(classifyIpBlockReason("::ffff:0a00:1", true)).not.toBeNull();
  });
});
