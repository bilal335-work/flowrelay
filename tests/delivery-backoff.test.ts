import { describe, expect, it } from "vitest";
import { computeBackoffMs } from "@/lib/delivery-engine";

describe("Delivery exponential backoff", () => {
  it("doubles delay per failed attempt and caps at 60 seconds", () => {
    expect(computeBackoffMs(1, 2000)).toBe(2000);
    expect(computeBackoffMs(2, 2000)).toBe(4000);
    expect(computeBackoffMs(3, 2000)).toBe(8000);
    expect(computeBackoffMs(4, 2000)).toBe(16000);
    expect(computeBackoffMs(10, 2000)).toBe(60000);
  });
});
