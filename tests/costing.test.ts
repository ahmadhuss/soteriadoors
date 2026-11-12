import { describe, expect, it } from "vitest";
import { calculateDoorCost, calculateProjectCost } from "@/lib/costing";
import { formatMoney } from "@/lib/money";

const bom = [
  { componentName: "Panel", qtyPerDoor: "1", unitCost: "310.10" },
  { componentName: "Hinges", qtyPerDoor: "3", unitCost: "12.35" },
  { componentName: "Seal", qtyPerDoor: "5.2", unitCost: "1.10" },
];

describe("decimal-safe costing", () => {
  it("avoids floating point drift", () => {
    const r = calculateDoorCost(
      { doorId: "a", reference: "D", qty: 1, bom: [{ componentName: "x", qtyPerDoor: "3", unitCost: "0.10" }] },
      { laborCostPerDoor: "0", markupPercent: "0" },
    );
    expect(r.materialPerDoor.toFixed(2)).toBe("0.30");
  });

  it("computes door line quantities, material, labor and selling price", () => {
    const r = calculateDoorCost({ doorId: "a", reference: "D-101", qty: 4, bom }, { laborCostPerDoor: "100.00", markupPercent: "25" });
    expect(r.materialPerDoor.toFixed(3)).toBe("352.870"); // 310.10 + 37.05 + 5.72
    expect(r.costPerDoor.toFixed(3)).toBe("452.870");
    expect(r.unitSellingPrice.toFixed(2)).toBe("566.09"); // 452.87 × 1.25 = 566.0875 → half-up
    expect(r.materialTotal.toFixed(2)).toBe("1411.48");
    expect(r.laborTotal.toFixed(2)).toBe("400.00");
    expect(r.saleTotal.toFixed(2)).toBe("2264.36"); // 566.09 × 4 (reconciles with quotation lines)
  });

  it("computes project totals and gross margin", () => {
    const total = calculateProjectCost(
      [
        { doorId: "a", reference: "D-101", qty: 4, bom },
        { doorId: "b", reference: "D-102", qty: 3, bom: bom.slice(0, 2) },
      ],
      { laborCostPerDoor: "100.00", markupPercent: "25" },
    );
    expect(total.totalDoorQty).toBe(7);
    expect(total.saleTotal.minus(total.costTotal).toFixed(2)).toBe(total.grossMargin.toFixed(2));
    expect(total.costTotal.toFixed(2)).toBe("3152.93"); // 4×452.87 + 3×(310.10+37.05+100)
    expect(total.grossMarginPercent.gt(0)).toBe(true);
  });

  it("handles empty projects without dividing by zero", () => {
    const total = calculateProjectCost([], { laborCostPerDoor: "0", markupPercent: "20" });
    expect(total.grossMarginPercent.toString()).toBe("0");
  });

  it("formats USD", () => {
    expect(formatMoney("1234567.5")).toBe("$1,234,567.50");
  });
});
