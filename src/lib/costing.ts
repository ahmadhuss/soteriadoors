import { Decimal, dec, round2, type DecimalLike } from "./money";

/**
 * Preliminary BOM & costing (pure, decimal-safe, client + server safe).
 *
 * Formulas (USD, preliminary estimates only):
 *   materialPerDoor   = Σ (qtyPerDoor × unitCost)
 *   laborPerDoor      = project labor cost per door
 *   costPerDoor       = materialPerDoor + laborPerDoor
 *   unitSellingPrice  = round2( costPerDoor × (1 + markup% / 100) )
 *   line cost         = costPerDoor × door qty
 *   line sale         = unitSellingPrice × door qty        (so quotation totals reconcile)
 *   gross margin      = total sale − total cost
 *   gross margin %    = gross margin ÷ total sale × 100
 */

export interface BomLineInput {
  componentName: string;
  qtyPerDoor: DecimalLike;
  unitCost: DecimalLike;
}

export interface DoorCostInput {
  doorId: string;
  reference: string;
  qty: number;
  bom: BomLineInput[];
}

export interface CostSettings {
  laborCostPerDoor: DecimalLike;
  markupPercent: DecimalLike;
}

export interface BomLineResult {
  componentName: string;
  qtyPerDoor: Decimal;
  unitCost: Decimal;
  lineCostPerDoor: Decimal;
}

export interface DoorCostResult {
  doorId: string;
  reference: string;
  qty: number;
  lines: BomLineResult[];
  materialPerDoor: Decimal;
  laborPerDoor: Decimal;
  costPerDoor: Decimal;
  unitSellingPrice: Decimal;
  materialTotal: Decimal;
  laborTotal: Decimal;
  costTotal: Decimal;
  saleTotal: Decimal;
}

export interface ProjectCostResult {
  doors: DoorCostResult[];
  totalDoorQty: number;
  materialTotal: Decimal;
  laborTotal: Decimal;
  costTotal: Decimal;
  saleTotal: Decimal;
  grossMargin: Decimal;
  grossMarginPercent: Decimal;
}

export function calculateDoorCost(door: DoorCostInput, settings: CostSettings): DoorCostResult {
  const labor = dec(settings.laborCostPerDoor);
  const markup = dec(settings.markupPercent);
  const qty = Math.max(0, Math.trunc(door.qty));

  const lines: BomLineResult[] = door.bom.map((l) => {
    const qtyPerDoor = dec(l.qtyPerDoor);
    const unitCost = dec(l.unitCost);
    return {
      componentName: l.componentName,
      qtyPerDoor,
      unitCost,
      lineCostPerDoor: qtyPerDoor.mul(unitCost),
    };
  });

  const materialPerDoor = lines.reduce((sum, l) => sum.plus(l.lineCostPerDoor), new Decimal(0));
  const costPerDoor = materialPerDoor.plus(labor);
  const unitSellingPrice = round2(costPerDoor.mul(new Decimal(1).plus(markup.div(100))));

  return {
    doorId: door.doorId,
    reference: door.reference,
    qty,
    lines,
    materialPerDoor,
    laborPerDoor: labor,
    costPerDoor,
    unitSellingPrice,
    materialTotal: materialPerDoor.mul(qty),
    laborTotal: labor.mul(qty),
    costTotal: costPerDoor.mul(qty),
    saleTotal: unitSellingPrice.mul(qty),
  };
}

export function calculateProjectCost(doors: DoorCostInput[], settings: CostSettings): ProjectCostResult {
  const results = doors.map((d) => calculateDoorCost(d, settings));
  const sum = (pick: (d: DoorCostResult) => Decimal) =>
    results.reduce((acc, d) => acc.plus(pick(d)), new Decimal(0));

  const costTotal = sum((d) => d.costTotal);
  const saleTotal = sum((d) => d.saleTotal);
  const grossMargin = saleTotal.minus(costTotal);
  const grossMarginPercent = saleTotal.isZero() ? new Decimal(0) : grossMargin.div(saleTotal).mul(100);

  return {
    doors: results,
    totalDoorQty: results.reduce((n, d) => n + d.qty, 0),
    materialTotal: sum((d) => d.materialTotal),
    laborTotal: sum((d) => d.laborTotal),
    costTotal,
    saleTotal,
    grossMargin,
    grossMarginPercent,
  };
}
