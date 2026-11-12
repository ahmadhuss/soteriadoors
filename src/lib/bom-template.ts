/**
 * Starter component list for a door's PRELIMINARY BOM. Names, quantities and unit costs are
 * starting values — not engineering data and not an approved
 * manufacturing BOM. Users are expected to edit every value.
 */
export const BOM_STARTER_COMPONENTS: { componentName: string; qtyPerDoor: string; unitCost: string }[] = [
  { componentName: "Door panel (leaf)", qtyPerDoor: "1", unitCost: "320.00" },
  { componentName: "Door frame set", qtyPerDoor: "1", unitCost: "145.00" },
  { componentName: "Hinges", qtyPerDoor: "3", unitCost: "12.50" },
  { componentName: "Lockset", qtyPerDoor: "1", unitCost: "58.00" },
  { componentName: "Door closer", qtyPerDoor: "1", unitCost: "42.00" },
  { componentName: "Perimeter seals (set)", qtyPerDoor: "1", unitCost: "18.50" },
];

export const DEFAULT_LABOR_PER_DOOR = "120.00";
export const DEFAULT_MARKUP_PERCENT = "25.00";
