"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import { ArrowRight, Calculator, Plus, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/Field";
import { InlineAlert } from "@/components/ui/InlineAlert";
import { CostingSkeleton } from "@/components/skeletons/PageSkeletons";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusChip } from "@/components/ui/StatusChip";
import { Table } from "@/components/ui/Table";
import { TechnicalNotice } from "@/components/ui/TechnicalNotice";
import { useToast } from "@/components/ui/Toast";
import type { BomLineDto, CostingDto } from "@/contracts";
import { useCosting, useSaveCosting } from "@/hooks/use-costing";
import { useSession } from "@/hooks/use-session";
import { BOM_STARTER_COMPONENTS } from "@/lib/bom-template";
import { calculateProjectCost } from "@/lib/costing";
import { DOOR_CATEGORY_LABEL } from "@/lib/domain";
import { formatMoney, formatPercent } from "@/lib/money";
import { ApiError, errorText } from "@/services/api-response";
import styles from "./CostingView.module.css";

const QTY = /^\d{1,7}(\.\d{1,3})?$/;
const MONEY = /^\d{1,9}(\.\d{1,2})?$/;
const PERCENT = /^\d{1,3}(\.\d{1,2})?$/;

export function CostingView() {
  const { id: projectId } = useParams<{ id: string }>();
  const { data, isPending, error } = useCosting(projectId);

  return (
    <>
      <PageHeader
        title="Preliminary BOM & costing"
        description="Editable draft component requirements and unit costs for each door line. Totals update as you type; nothing is saved until you choose Save."
      />
      <div className={styles.stack}>
        <InlineAlert tone="brand" title="Preliminary BOM (Atome) ≠ approved manufacturing BOM (Odoo)">
          These are draft estimates for pricing only. An approved manufacturing BOM lives in Odoo and is not created or changed here. All amounts are in USD.
        </InlineAlert>
        <TechnicalNotice indicative />
        {isPending ? (
          <CostingSkeleton />
        ) : error || !data ? (
          <InlineAlert tone="danger" title="Could not load costing">
            {errorText(error)}
          </InlineAlert>
        ) : data.doors.length === 0 ? (
          <Card>
            <EmptyState
              icon={<Calculator size={22} aria-hidden />}
              title="No doors to cost yet"
              description="Add or approve doors on the schedule first; each door line gets its own preliminary BOM."
              action={<Button href={`/projects/${projectId}/doors`}>Go to door schedule</Button>}
            />
          </Card>
        ) : (
          <CostingEditor key={data.doors.map((d) => d.id).join("|")} data={data} projectId={projectId} />
        )}
      </div>
    </>
  );
}

function CostingEditor({ data, projectId }: { data: CostingDto; projectId: string }) {
  const toast = useToast();
  const { can } = useSession();
  const save = useSaveCosting(projectId);
  const [labor, setLabor] = useState(data.laborCostPerDoor);
  const [markup, setMarkup] = useState(data.markupPercent);
  const [lines, setLines] = useState<Record<string, BomLineDto[]>>(() => Object.fromEntries(data.doors.map((d) => [d.id, d.lines])));
  const [dirty, setDirty] = useState(!data.hasSavedEstimate);

  const laborValid = MONEY.test(labor.trim());
  const markupValid = PERCENT.test(markup.trim()) && Number(markup) <= 500;
  const lineValid = (l: BomLineDto) => l.componentName.trim() !== "" && QTY.test(l.qtyPerDoor.trim()) && Number(l.qtyPerDoor) > 0 && MONEY.test(l.unitCost.trim());
  const allValid = laborValid && markupValid && data.doors.every((d) => lines[d.id].every(lineValid));

  const result = useMemo(
    () =>
      calculateProjectCost(
        data.doors.map((d) => ({
          doorId: d.id,
          reference: d.reference,
          qty: d.qty,
          bom: lines[d.id].map((l) => ({
            componentName: l.componentName,
            qtyPerDoor: QTY.test(l.qtyPerDoor.trim()) ? l.qtyPerDoor : "0",
            unitCost: MONEY.test(l.unitCost.trim()) ? l.unitCost : "0",
          })),
        })),
        { laborCostPerDoor: laborValid ? labor : "0", markupPercent: markupValid ? markup : "0" },
      ),
    [data.doors, lines, labor, laborValid, markup, markupValid],
  );

  const edit = (doorId: string, next: BomLineDto[]) => {
    setLines((cur) => ({ ...cur, [doorId]: next }));
    setDirty(true);
  };
  const patchLine = (doorId: string, i: number, patch: Partial<BomLineDto>) => edit(doorId, lines[doorId].map((l, j) => (j === i ? { ...l, ...patch } : l)));

  function doSave() {
    save.mutate(
      { laborCostPerDoor: labor.trim(), markupPercent: markup.trim(), doors: data.doors.map((d) => ({ doorId: d.id, lines: lines[d.id].map((l) => ({ ...l, componentName: l.componentName.trim(), qtyPerDoor: l.qtyPerDoor.trim(), unitCost: l.unitCost.trim() })) })) },
      {
        onSuccess: () => {
          setDirty(false);
          toast.success("Preliminary BOM and cost estimate saved.");
        },
        onError: (e) => toast.error(e instanceof ApiError && Object.keys(e.fields).length ? `${e.message}: check the highlighted values.` : errorText(e)),
      },
    );
  }

  return (
    <>
      <Card title="Cost settings" description="Applied to every door in this project">
        <div className={styles.settings}>
          <Input
            label="Labor estimate per door (USD)"
            inputMode="decimal"
            value={labor}
            onChange={(e) => {
              setLabor(e.target.value);
              setDirty(true);
            }}
            error={laborValid ? undefined : "Enter an amount, e.g. 120.00"}
            disabled={!can.edit}
          />
          <Input
            label="Markup (%)"
            inputMode="decimal"
            value={markup}
            onChange={(e) => {
              setMarkup(e.target.value);
              setDirty(true);
            }}
            error={markupValid ? undefined : "Enter a percentage, e.g. 25"}
            disabled={!can.edit}
          />
        </div>
      </Card>

      {data.doors.map((door) => {
        const cost = result.doors.find((r) => r.doorId === door.id)!;
        const rows = lines[door.id];
        return (
          <Card
            key={door.id}
            title={`${door.reference} · ${DOOR_CATEGORY_LABEL[door.category]}`}
            description={`${door.qty} unit(s) · ${door.heightMm} × ${door.widthMm} mm`}
            actions={<StatusChip tone={door.reviewStatus === "APPROVED" ? "success" : "warning"}>{door.reviewStatus === "APPROVED" ? "Schedule approved" : "Schedule in draft"}</StatusChip>}
            flush
          >
            <Table caption={`${door.reference} components`} dense>
              <thead>
                <tr>
                  <th>Component</th>
                  <th className="num">Qty / door</th>
                  <th className="num">Unit cost (USD)</th>
                  <th className="num">Cost / door</th>
                  <th>Notes</th>
                  <th>
                    <span className={styles.srOnly}>Remove</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className={styles.emptyRow}>
                      No components yet. Add the starter set (every value is editable) or add components one by one.
                    </td>
                  </tr>
                ) : null}
                {rows.map((l, i) => (
                  <tr key={i}>
                    <td>
                      <input className={styles.cell} aria-label="Component name" value={l.componentName} onChange={(e) => patchLine(door.id, i, { componentName: e.target.value })} aria-invalid={l.componentName.trim() === ""} disabled={!can.edit} maxLength={120} />
                    </td>
                    <td className="num">
                      <input className={`${styles.cell} ${styles.numeric}`} aria-label="Quantity per door" inputMode="decimal" value={l.qtyPerDoor} onChange={(e) => patchLine(door.id, i, { qtyPerDoor: e.target.value })} aria-invalid={!(QTY.test(l.qtyPerDoor.trim()) && Number(l.qtyPerDoor) > 0)} disabled={!can.edit} />
                    </td>
                    <td className="num">
                      <input className={`${styles.cell} ${styles.numeric}`} aria-label="Unit cost" inputMode="decimal" value={l.unitCost} onChange={(e) => patchLine(door.id, i, { unitCost: e.target.value })} aria-invalid={!MONEY.test(l.unitCost.trim())} disabled={!can.edit} />
                    </td>
                    <td className="num">{formatMoney(cost.lines[i]?.lineCostPerDoor ?? 0)}</td>
                    <td>
                      <input className={styles.cell} aria-label="Notes" value={l.notes} onChange={(e) => patchLine(door.id, i, { notes: e.target.value })} disabled={!can.edit} maxLength={300} />
                    </td>
                    <td>
                      <Button variant="ghost" size="sm" aria-label={`Remove ${l.componentName || "component"}`} onClick={() => edit(door.id, rows.filter((_, j) => j !== i))} disabled={!can.edit}>
                        <Trash2 size={14} aria-hidden />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={3}>Material per door</td>
                  <td className="num">{formatMoney(cost.materialPerDoor)}</td>
                  <td colSpan={2} />
                </tr>
              </tfoot>
            </Table>

            <div className={styles.doorFooter}>
              <div className={styles.doorButtons}>
                <Button variant="secondary" size="sm" icon={<Plus size={14} aria-hidden />} onClick={() => edit(door.id, [...rows, { componentName: "", qtyPerDoor: "1", unitCost: "0.00", notes: "" }])} disabled={!can.edit}>
                  Add component
                </Button>
                {rows.length === 0 ? (
                  <Button variant="secondary" size="sm" onClick={() => edit(door.id, BOM_STARTER_COMPONENTS.map((c) => ({ ...c, notes: "Starter value" })))} disabled={!can.edit}>
                    Add starter components
                  </Button>
                ) : null}
              </div>
              <dl className={styles.doorTotals}>
                <div>
                  <dt>Labor / door</dt>
                  <dd>{formatMoney(cost.laborPerDoor)}</dd>
                </div>
                <div>
                  <dt>Cost / door</dt>
                  <dd>{formatMoney(cost.costPerDoor)}</dd>
                </div>
                <div>
                  <dt>Selling price / door</dt>
                  <dd>{formatMoney(cost.unitSellingPrice)}</dd>
                </div>
                <div>
                  <dt>× {cost.qty} = line sale</dt>
                  <dd>
                    <strong>{formatMoney(cost.saleTotal)}</strong>
                  </dd>
                </div>
              </dl>
            </div>
          </Card>
        );
      })}

      <Card title="Project totals" description={`${result.totalDoorQty} door unit(s) across ${data.doors.length} line(s)`}>
        <dl className={styles.totals}>
          <div>
            <dt>Estimated material cost</dt>
            <dd>{formatMoney(result.materialTotal)}</dd>
          </div>
          <div>
            <dt>Labor estimate</dt>
            <dd>{formatMoney(result.laborTotal)}</dd>
          </div>
          <div>
            <dt>Total cost</dt>
            <dd>{formatMoney(result.costTotal)}</dd>
          </div>
          <div className={styles.highlight}>
            <dt>Suggested sale value</dt>
            <dd>{formatMoney(result.saleTotal)}</dd>
          </div>
          <div>
            <dt>Estimated gross margin</dt>
            <dd>
              {formatMoney(result.grossMargin)} <span className={styles.pct}>({formatPercent(result.grossMarginPercent)})</span>
            </dd>
          </div>
        </dl>
        <details className={styles.formulas}>
          <summary>How these figures are calculated</summary>
          <ul>
            <li>Material / door = Σ (qty per door × unit cost)</li>
            <li>Cost / door = material / door + labor / door</li>
            <li>Selling price / door = cost / door × (1 + markup ÷ 100), rounded half-up to cents</li>
            <li>Line cost = cost / door × door quantity · Line sale = selling price / door × door quantity</li>
            <li>Gross margin = total sale − total cost · Margin % = gross margin ÷ total sale</li>
          </ul>
          <p>Decimal arithmetic is used throughout (no floating-point money). Amounts are preliminary estimates, not production costs.</p>
        </details>
      </Card>

      <div className={styles.footer}>
        {!allValid ? <span className={styles.invalidNote}>Fix the highlighted values to save.</span> : dirty ? <span className={styles.dirtyNote}>Unsaved changes</span> : <span className={styles.savedNote}>All changes saved</span>}
        <Button variant="secondary" icon={<Save size={16} aria-hidden />} onClick={doSave} loading={save.isPending} disabled={!can.edit || !allValid || !dirty}>
          Save costing
        </Button>
        <Button href={`/projects/${projectId}/quotation`} icon={<ArrowRight size={16} aria-hidden />}>
          Continue to quotation
        </Button>
      </div>
      {dirty ? (
        <p className={styles.hintLine}>
          Save before preparing a quotation — the quotation is built from the saved costing, not from unsaved edits. <Link href={`/projects/${projectId}/quotation`}>Open quotation anyway</Link>
        </p>
      ) : null}
    </>
  );
}
