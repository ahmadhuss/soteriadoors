"use client";

import { useState, type FormEvent } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input, Select, Textarea } from "@/components/ui/Field";
import { InlineAlert } from "@/components/ui/InlineAlert";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import type { DoorDto, DoorInputDto, HardwareInputDto } from "@/contracts";
import { useSaveDoor } from "@/hooks/use-doors";
import { DOOR_CATEGORIES, DOOR_CATEGORY_LABEL, HARDWARE_CATEGORIES, HARDWARE_CATEGORY_LABEL } from "@/lib/domain";
import { ApiError } from "@/services/api-response";
import styles from "./DoorFormModal.module.css";

interface FormState extends Omit<DoorInputDto, "qty" | "heightMm" | "widthMm"> {
  qty: string;
  heightMm: string;
  widthMm: string;
}

function initial(door?: DoorDto): FormState {
  return {
    reference: door?.reference ?? "",
    category: door?.category ?? "STANDARD",
    qty: String(door?.qty ?? 1),
    heightMm: String(door?.heightMm ?? 2100),
    widthMm: String(door?.widthMm ?? 900),
    fireRating: door?.fireRating ?? "",
    frameMaterial: door?.frameMaterial ?? "",
    notes: door?.notes ?? "",
    hardware: door?.hardware.map(({ category, description, quantityPerDoor, verified }) => ({ category, description, quantityPerDoor, verified })) ?? [],
  };
}

interface Props {
  open: boolean;
  onClose: () => void;
  projectId: string;
  door?: DoorDto;
}

export function DoorFormModal({ open, onClose, projectId, door }: Props) {
  return (
    <Modal open={open} onClose={onClose} title={door ? `Edit door ${door.reference}` : "Add door"} description="Editing a door sends it back to Draft for re-review." size="lg">
      <DoorForm key={door?.id ?? "new"} projectId={projectId} door={door} onClose={onClose} />
    </Modal>
  );
}

function DoorForm({ projectId, door, onClose }: Omit<Props, "open">) {
  const toast = useToast();
  const save = useSaveDoor(projectId);
  const [v, setV] = useState<FormState>(() => initial(door));
  const error = save.error instanceof ApiError ? save.error : null;
  const fields = error?.fields ?? {};

  const set = <K extends keyof FormState>(key: K) => (e: { target: { value: string } }) => setV((cur) => ({ ...cur, [key]: e.target.value as FormState[K] }));
  const setHw = (i: number, patch: Partial<HardwareInputDto>) => setV((cur) => ({ ...cur, hardware: cur.hardware.map((h, j) => (j === i ? { ...h, ...patch } : h)) }));

  function submit(e: FormEvent) {
    e.preventDefault();
    const input: DoorInputDto = { ...v, qty: Number(v.qty), heightMm: Number(v.heightMm), widthMm: Number(v.widthMm) };
    save.mutate(
      { doorId: door?.id, input },
      {
        onSuccess: () => {
          toast.success(door ? `Door ${v.reference} updated — it needs re-review.` : `Door ${v.reference} added as a draft.`);
          onClose();
        },
      },
    );
  }

  return (
    <form onSubmit={submit} className={styles.form} noValidate>
      {error && !Object.keys(fields).length ? <InlineAlert tone="danger">{error.message}</InlineAlert> : null}
      {fields.hardware ? <InlineAlert tone="danger" title="Check the hardware rows">{fields.hardware[0]}</InlineAlert> : null}
      {error?.code === "CONFLICT" ? <InlineAlert tone="danger">{error.message}</InlineAlert> : null}

      <div className={styles.grid}>
        <Input label="Door mark" value={v.reference} onChange={set("reference")} error={fields.reference?.[0]} required maxLength={40} />
        <Select label="Category" value={v.category} onChange={set("category")} options={DOOR_CATEGORIES.map((c) => ({ value: c, label: DOOR_CATEGORY_LABEL[c] }))} />
        <Input label="Quantity" type="number" min={1} value={v.qty} onChange={set("qty")} error={fields.qty?.[0]} required />
        <Input label="Height (mm)" type="number" min={300} value={v.heightMm} onChange={set("heightMm")} error={fields.heightMm?.[0]} required />
        <Input label="Width (mm)" type="number" min={300} value={v.widthMm} onChange={set("widthMm")} error={fields.widthMm?.[0]} required />
        <Input label="Fire-rating text" value={v.fireRating} onChange={set("fireRating")} error={fields.fireRating?.[0]} hint="As written in the specification — not a certification" maxLength={120} />
        <Input label="Material / frame" value={v.frameMaterial} onChange={set("frameMaterial")} error={fields.frameMaterial?.[0]} maxLength={200} wrapperClassName={styles.span2} />
        <Textarea label="Notes" value={v.notes} onChange={set("notes")} error={fields.notes?.[0]} maxLength={1000} wrapperClassName={styles.span3} />
      </div>

      <section className={styles.hardware} aria-labelledby="hw-title">
        <div className={styles.hwHead}>
          <h3 id="hw-title">Hardware</h3>
          <span className={styles.badge}>Unverified until confirmed</span>
        </div>
        {v.hardware.length === 0 ? <p className={styles.muted}>No hardware yet.</p> : null}
        {v.hardware.map((h, i) => (
          <div key={i} className={styles.hwRow}>
            <Select label="Category" value={h.category} onChange={(e) => setHw(i, { category: e.target.value as HardwareInputDto["category"] })} options={HARDWARE_CATEGORIES.map((c) => ({ value: c, label: HARDWARE_CATEGORY_LABEL[c] }))} />
            <Input label="Description" value={h.description} onChange={(e) => setHw(i, { description: e.target.value })} maxLength={200} required />
            <Input label="Qty / door" type="number" min={1} value={h.quantityPerDoor} onChange={(e) => setHw(i, { quantityPerDoor: Number(e.target.value) })} required />
            <label className={styles.check}>
              <input type="checkbox" checked={h.verified} onChange={(e) => setHw(i, { verified: e.target.checked })} />
              Verified
            </label>
            <Button variant="ghost" size="sm" className={styles.hwRemove} aria-label="Remove hardware row" onClick={() => setV((cur) => ({ ...cur, hardware: cur.hardware.filter((_, j) => j !== i) }))}>
              <Trash2 size={15} aria-hidden />
            </Button>
          </div>
        ))}
        <Button variant="secondary" size="sm" icon={<Plus size={14} aria-hidden />} onClick={() => setV((cur) => ({ ...cur, hardware: [...cur.hardware, { category: "HINGE", description: "", quantityPerDoor: 1, verified: false }] }))}>
          Add hardware
        </Button>
      </section>

      <div className={styles.actions}>
        <Button variant="secondary" onClick={onClose} disabled={save.isPending}>
          Cancel
        </Button>
        <Button type="submit" loading={save.isPending}>
          {door ? "Save door" : "Add door"}
        </Button>
      </div>
    </form>
  );
}
