"use client";

import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import { Check, DoorOpen, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { InlineAlert } from "@/components/ui/InlineAlert";
import { DoorsSkeleton } from "@/components/skeletons/PageSkeletons";
import { ConfirmDialog } from "@/components/ui/Modal";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusChip } from "@/components/ui/StatusChip";
import { Table } from "@/components/ui/Table";
import { TechnicalNotice } from "@/components/ui/TechnicalNotice";
import { useToast } from "@/components/ui/Toast";
import type { DoorDto } from "@/contracts";
import { useApproveDoor, useDeleteDoor, useDoors } from "@/hooks/use-doors";
import { useSession } from "@/hooks/use-session";
import { DOOR_CATEGORY_LABEL, HARDWARE_CATEGORIES, HARDWARE_CATEGORY_LABEL, REVIEW_STATUS_LABEL, REVIEW_STATUS_TONE } from "@/lib/domain";
import { errorText } from "@/services/api-response";
import { DoorFormModal } from "./DoorFormModal";
import styles from "./DoorsView.module.css";

export function DoorsView() {
  const { id: projectId } = useParams<{ id: string }>();
  const toast = useToast();
  const { can } = useSession();
  const { data: doors, isPending, error } = useDoors(projectId);
  const approve = useApproveDoor(projectId);
  const remove = useDeleteDoor(projectId);
  const [editing, setEditing] = useState<DoorDto | "new" | null>(null);
  const [deleting, setDeleting] = useState<DoorDto | null>(null);

  const summary = useMemo(() => {
    const list = doors ?? [];
    const units = list.reduce((n, d) => n + d.qty, 0);
    const byCategory = new Map<string, number>();
    const hardware = new Map<string, number>();
    for (const d of list) {
      byCategory.set(d.category, (byCategory.get(d.category) ?? 0) + d.qty);
      for (const h of d.hardware) hardware.set(h.category, (hardware.get(h.category) ?? 0) + h.quantityPerDoor * d.qty);
    }
    return {
      lines: list.length,
      units,
      approved: list.filter((d) => d.reviewStatus === "APPROVED").length,
      byCategory: [...byCategory.entries()],
      hardware: HARDWARE_CATEGORIES.filter((c) => hardware.has(c)).map((c) => [c, hardware.get(c)!] as const),
      unverified: list.reduce((n, d) => n + d.hardware.filter((h) => !h.verified).length, 0),
    };
  }, [doors]);

  function doApprove(door: DoorDto) {
    approve.mutate(door.id, {
      onSuccess: () => toast.success(`Door ${door.reference} approved.`),
      onError: (e) => toast.error(errorText(e)),
    });
  }

  function doDelete() {
    if (!deleting) return;
    remove.mutate(deleting.id, {
      onSuccess: () => {
        toast.success(`Door ${deleting.reference} removed.`);
        setDeleting(null);
      },
      onError: (e) => {
        toast.error(errorText(e));
        setDeleting(null);
      },
    });
  }

  return (
    <>
      <PageHeader
        title="Door & hardware schedule"
        description="Editable schedule for this project. Editing a door sends it back to Draft until a Reviewer approves it."
        actions={
          <Button icon={<Plus size={16} aria-hidden />} onClick={() => setEditing("new")} disabled={!can.edit}>
            Add door
          </Button>
        }
      />

      <div className={styles.stack}>
        <TechnicalNotice indicative />

        {isPending ? (
          <DoorsSkeleton />
        ) : error || !doors ? (
          <InlineAlert tone="danger" title="Could not load the door schedule">
            {errorText(error)}
          </InlineAlert>
        ) : doors.length === 0 ? (
          <Card>
            <EmptyState
              icon={<DoorOpen size={22} aria-hidden />}
              title="No doors in this schedule"
              description="Approve a reviewed specification draft to create doors automatically, or add one manually."
              action={
                <div className={styles.emptyActions}>
                  <Button href={`/projects/${projectId}/specifications`} variant="secondary">
                    Go to specification review
                  </Button>
                  {can.edit ? <Button onClick={() => setEditing("new")}>Add door</Button> : null}
                </div>
              }
            />
          </Card>
        ) : (
          <>
            <div className={styles.kpis}>
              <div className={styles.kpi}>
                <strong>{summary.lines}</strong>
                <span>door lines</span>
              </div>
              <div className={styles.kpi}>
                <strong>{summary.units}</strong>
                <span>total units</span>
              </div>
              <div className={styles.kpi}>
                <strong>
                  {summary.approved}/{summary.lines}
                </strong>
                <span>approved</span>
              </div>
              <div className={styles.kpi}>
                <strong>{summary.unverified}</strong>
                <span>unverified hardware items</span>
              </div>
            </div>

            <Card flush>
              <Table caption="Door schedule">
                <thead>
                  <tr>
                    <th>Mark</th>
                    <th>Category</th>
                    <th className="num">Qty</th>
                    <th className="num">H × W (mm)</th>
                    <th>Fire-rating text</th>
                    <th>Material / frame</th>
                    <th>Hardware</th>
                    <th>Status</th>
                    <th>
                      <span className={styles.srOnly}>Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {doors.map((d) => (
                    <tr key={d.id}>
                      <td>
                        <strong>{d.reference}</strong>
                        {d.notes ? <span className={styles.note}>{d.notes}</span> : null}
                      </td>
                      <td>{DOOR_CATEGORY_LABEL[d.category]}</td>
                      <td className="num">{d.qty}</td>
                      <td className="num">
                        {d.heightMm} × {d.widthMm}
                      </td>
                      <td>{d.fireRating ?? "—"}</td>
                      <td>{d.frameMaterial ?? "—"}</td>
                      <td>
                        {d.hardware.length === 0 ? (
                          "—"
                        ) : (
                          <ul className={styles.hw}>
                            {d.hardware.map((h) => (
                              <li key={h.id} title={h.verified ? "Marked verified by a user" : "Unverified"}>
                                {h.quantityPerDoor}× {HARDWARE_CATEGORY_LABEL[h.category]}: {h.description}
                                {!h.verified ? <span className={styles.unverified}>unverified</span> : null}
                              </li>
                            ))}
                          </ul>
                        )}
                      </td>
                      <td>
                        <StatusChip tone={REVIEW_STATUS_TONE[d.reviewStatus]}>{REVIEW_STATUS_LABEL[d.reviewStatus]}</StatusChip>
                      </td>
                      <td>
                        <div className={styles.rowActions}>
                          {d.reviewStatus !== "APPROVED" ? (
                            <Button size="sm" variant="secondary" icon={<Check size={14} aria-hidden />} onClick={() => doApprove(d)} loading={approve.isPending && approve.variables === d.id} disabled={!can.approve || approve.isPending} title={can.approve ? undefined : "Reviewer role required"}>
                              Approve
                            </Button>
                          ) : null}
                          <Button size="sm" variant="ghost" icon={<Pencil size={14} aria-hidden />} onClick={() => setEditing(d)} disabled={!can.edit} aria-label={`Edit ${d.reference}`}>
                            Edit
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => setDeleting(d)} disabled={!can.edit} aria-label={`Remove ${d.reference}`}>
                            <Trash2 size={14} aria-hidden />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </Card>

            <div className={styles.summaryGrid}>
              <Card title="Door quantity summary" description="Units across the whole project">
                <ul className={styles.summaryList}>
                  {summary.byCategory.map(([cat, n]) => (
                    <li key={cat}>
                      <span>{DOOR_CATEGORY_LABEL[cat as keyof typeof DOOR_CATEGORY_LABEL]}</span>
                      <strong>{n}</strong>
                    </li>
                  ))}
                  <li className={styles.total}>
                    <span>Total units</span>
                    <strong>{summary.units}</strong>
                  </li>
                </ul>
              </Card>
              <Card title="Hardware quantity summary" description="Quantity per door × door quantity — unverified until confirmed">
                {summary.hardware.length === 0 ? (
                  <p className={styles.muted}>No hardware recorded.</p>
                ) : (
                  <ul className={styles.summaryList}>
                    {summary.hardware.map(([cat, n]) => (
                      <li key={cat}>
                        <span>{HARDWARE_CATEGORY_LABEL[cat]}</span>
                        <strong>{n}</strong>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </div>
          </>
        )}
      </div>

      <DoorFormModal open={editing !== null} onClose={() => setEditing(null)} projectId={projectId} door={editing && editing !== "new" ? editing : undefined} />

      <ConfirmDialog
        open={deleting !== null}
        title={`Remove door ${deleting?.reference ?? ""}?`}
        message="The door, its hardware list and its preliminary BOM lines will be removed from this project. Existing quotation lines keep their saved snapshot."
        confirmLabel="Remove door"
        tone="danger"
        loading={remove.isPending}
        onCancel={() => setDeleting(null)}
        onConfirm={doDelete}
      />
    </>
  );
}
