import { describe, expect, it } from "vitest";
import { applyFieldMappings, evaluateFilterRules } from "@/lib/rules";

describe("Destination filtering and field mapping", () => {
  const sample = {
    event: "order.placed",
    priority: "rush",
    order: {
      id: "NF-4082",
      total_cents: 94200,
    },
    customer: {
      company: "Cedar Creek Carpentry",
    },
  };

  it("evaluates filter operators on nested paths", () => {
    expect(
      evaluateFilterRules(sample, [
        { field: "event", operator: "equals", value: "order.placed" },
        { field: "priority", operator: "not_equals", value: "low" },
        { field: "customer.company", operator: "contains", value: "Cedar" },
        { field: "order.id", operator: "exists" },
      ])
    ).toBe(true);

    expect(
      evaluateFilterRules(sample, [
        { field: "event", operator: "equals", value: "order.cancelled" },
      ])
    ).toBe(false);
  });

  it("applies field mappings in MERGE and MAPPED_ONLY modes", () => {
    const raw = JSON.stringify(sample);
    const mappings = [
      { sourcePath: "order.id", targetKey: "reference_id" },
      { sourcePath: "order.total_cents", targetKey: "totals.cents" },
    ];

    const merged = JSON.parse(applyFieldMappings(raw, sample, mappings, "MERGE"));
    expect(merged.event).toBe("order.placed");
    expect(merged.reference_id).toBe("NF-4082");
    expect(merged.totals.cents).toBe(94200);

    const mappedOnly = JSON.parse(
      applyFieldMappings(raw, sample, mappings, "MAPPED_ONLY")
    );
    expect(mappedOnly).toEqual({
      reference_id: "NF-4082",
      totals: { cents: 94200 },
    });
  });
});
