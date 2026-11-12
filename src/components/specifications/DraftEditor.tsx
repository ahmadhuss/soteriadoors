"use client";

import { CheckCircle2, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input, Select, Textarea } from "@/components/ui/Field";
import { StatusChip } from "@/components/ui/StatusChip";
import type { ExtractedDoor, ExtractedDraft, ExtractedHardware } from "@/contracts";
import { DOOR_CATEGORIES, DOOR_CATEGORY_LABEL, HARDWARE_CATEGORIES, HARDWARE_CATEGORY_LABEL } from "@/lib/domain";
import styles from "./DraftEditor.module.css";

const numOrNull = (v: string): number | null => {
  if (v.trim() === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.trunc(n) : null;
};

interface Props {
  draft: ExtractedDraft;
  onChange: (next: ExtractedDraft) => void;
  readOnly: boolean;
  /** Door marks already approved individually; their cards are locked. */
  approvedRefs?: string[];
  canApprove?: boolean;
  onApproveDoor?: (reference: string) => void;
  /** Door mark currently being approved (shows the spinner on that card's button). */
  approvingRef?: string | null;
}

export function DraftEditor({ draft, onChange, readOnly, approvedRefs = [], canApprove = false, onApproveDoor, approvingRef = null }: Props) {
  const updateDoor = (index: number, patch: Partial<ExtractedDoor>) =>
    onChange({ ...draft, doors: draft.doors.map((d, i) => (i === index ? { ...d, ...patch } : d)) });

  const addDoor = () =>
    onChange({
      ...draft,
      doors: [
        ...draft.doors,
        {
          reference: "",
          category: "STANDARD",
          quantity: null,
          heightMm: null,
          widthMm: null,
          fireRating: null,
          frameMaterial: null,
          hardwareNotes: "",
          hardware: [],
          missingFields: [],
        },
      ],
    });

  return (
    <div className={styles.editor}>
      {draft.doors.length === 0 ? <p className={styles.empty}>No doors were extracted. Add a door manually below, or adjust the specification text and extract again.</p> : null}

      {draft.doors.map((door, i) => {
        const refError = door.reference.trim() === "" ? "Door mark is required" : draft.doors.some((d, j) => j !== i && d.reference.trim().toUpperCase() === door.reference.trim().toUpperCase()) ? "Duplicate door mark" : undefined;
        const approved = approvedRefs.includes(door.reference);
        const locked = readOnly || approved;
        const incomplete = !door.reference.trim() || !door.quantity || !door.heightMm || !door.widthMm || Boolean(refError);
        return (
          <fieldset key={i} className={styles.door} disabled={locked}>
            <legend className={styles.legend}>
              {door.reference.trim() || `Door ${i + 1}`}
              {approved ? <StatusChip tone="success">Approved</StatusChip> : !readOnly ? <StatusChip tone="warning">Pending approval</StatusChip> : null}
            </legend>

            {door.missingFields.length > 0 ? (
              <div className={styles.flags} role="note">
                <p className={styles.flagsTitle}>Flagged as missing or unclear</p>
                <ul>
                  {door.missingFields.map((m) => (
                    <li key={m}>{m}</li>
                  ))}
                </ul>
              </div>
            ) : null}

            <div className={styles.grid}>
              <Input label="Door mark" value={door.reference} onChange={(e) => updateDoor(i, { reference: e.target.value })} error={refError} required maxLength={40} />
              <Select
                label="Type"
                value={door.category}
                onChange={(e) => updateDoor(i, { category: e.target.value as ExtractedDoor["category"] })}
                options={DOOR_CATEGORIES.map((c) => ({ value: c, label: DOOR_CATEGORY_LABEL[c] }))}
              />
              <Input
                label="Quantity"
                type="number"
                min={1}
                value={door.quantity ?? ""}
                onChange={(e) => updateDoor(i, { quantity: numOrNull(e.target.value) })}
                error={door.quantity ? undefined : "Required before approval"}
                required
              />
              <Input
                label="Height (mm)"
                type="number"
                min={300}
                value={door.heightMm ?? ""}
                onChange={(e) => updateDoor(i, { heightMm: numOrNull(e.target.value) })}
                error={door.heightMm ? undefined : "Required before approval"}
                required
              />
              <Input
                label="Width (mm)"
                type="number"
                min={300}
                value={door.widthMm ?? ""}
                onChange={(e) => updateDoor(i, { widthMm: numOrNull(e.target.value) })}
                error={door.widthMm ? undefined : "Required before approval"}
                required
              />
              <Input
                label="Fire rating text"
                value={door.fireRating ?? ""}
                onChange={(e) => updateDoor(i, { fireRating: e.target.value || null })}
                hint="As written in the spec — not verified"
                maxLength={120}
              />
              <Input
                label="Frame / material"
                value={door.frameMaterial ?? ""}
                onChange={(e) => updateDoor(i, { frameMaterial: e.target.value || null })}
                maxLength={200}
                wrapperClassName={styles.span2}
              />
              <Textarea
                label="Hardware notes"
                value={door.hardwareNotes}
                onChange={(e) => updateDoor(i, { hardwareNotes: e.target.value })}
                maxLength={500}
                wrapperClassName={styles.span3}
              />
            </div>

            <HardwareRows
              hardware={door.hardware}
              readOnly={locked}
              onChange={(hardware) => updateDoor(i, { hardware })}
            />

            {approved ? (
              <p className={styles.approvedNote}>Approved. Any further change to this door is made on the Doors &amp; hardware page.</p>
            ) : !readOnly ? (
              <div className={styles.doorActions}>
                <Button
                  variant="danger"
                  size="sm"
                  icon={<Trash2 size={14} aria-hidden />}
                  onClick={() => onChange({ ...draft, doors: draft.doors.filter((_, j) => j !== i) })}
                >
                  Remove door
                </Button>
                {onApproveDoor ? (
                  <Button
                    size="sm"
                    icon={<CheckCircle2 size={14} aria-hidden />}
                    onClick={() => onApproveDoor(door.reference)}
                    loading={approvingRef === door.reference}
                    disabled={!canApprove || incomplete || approvingRef !== null}
                    title={!canApprove ? "Reviewer role required" : incomplete ? "Complete the door mark, quantity, height and width first" : undefined}
                  >
                    Approve this door
                  </Button>
                ) : null}
              </div>
            ) : null}
          </fieldset>
        );
      })}

      {!readOnly ? (
        <Button variant="secondary" icon={<Plus size={16} aria-hidden />} onClick={addDoor}>
          Add door manually
        </Button>
      ) : null}
    </div>
  );
}

function HardwareRows({ hardware, onChange, readOnly }: { hardware: ExtractedHardware[]; onChange: (h: ExtractedHardware[]) => void; readOnly: boolean }) {
  const update = (i: number, patch: Partial<ExtractedHardware>) => onChange(hardware.map((h, j) => (j === i ? { ...h, ...patch } : h)));
  return (
    <div className={styles.hardware}>
      <div className={styles.hardwareHead}>
        <h4>Suggested hardware</h4>
        <StatusChip tone="warning">Unverified</StatusChip>
      </div>
      {hardware.length === 0 ? <p className={styles.muted}>No hardware was extracted for this door.</p> : null}
      {hardware.map((h, i) => (
        <div key={i} className={styles.hwRow}>
          <Select
            label="Category"
            value={h.category}
            onChange={(e) => update(i, { category: e.target.value as ExtractedHardware["category"] })}
            options={HARDWARE_CATEGORIES.map((c) => ({ value: c, label: HARDWARE_CATEGORY_LABEL[c] }))}
          />
          <Input label="Description" value={h.description} onChange={(e) => update(i, { description: e.target.value })} maxLength={200} />
          <Input
            label="Qty / door"
            type="number"
            min={0}
            value={h.quantityPerDoor ?? ""}
            onChange={(e) => update(i, { quantityPerDoor: numOrNull(e.target.value) })}
            hint={h.quantityPerDoor === null ? "Not stated" : undefined}
          />
          <Select
            label="Spec status"
            value={h.status}
            onChange={(e) => update(i, { status: e.target.value as ExtractedHardware["status"] })}
            options={[
              { value: "required", label: "Required" },
              { value: "unconfirmed", label: "To be confirmed" },
            ]}
          />
          {!readOnly ? (
            <Button variant="ghost" size="sm" className={styles.hwRemove} aria-label={`Remove ${h.description || "hardware"}`} onClick={() => onChange(hardware.filter((_, j) => j !== i))}>
              <Trash2 size={15} aria-hidden />
            </Button>
          ) : null}
        </div>
      ))}
      {!readOnly ? (
        <Button
          variant="ghost"
          size="sm"
          icon={<Plus size={14} aria-hidden />}
          onClick={() => onChange([...hardware, { category: "OTHER", description: "", quantityPerDoor: 1, status: "unconfirmed" }])}
        >
          Add hardware
        </Button>
      ) : null}
    </div>
  );
}
