"use client";

import { useParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Check, Download, Eye, FileUp, PackageCheck, Send, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { FileUpload } from "@/components/ui/FileUpload";
import { Input, Select } from "@/components/ui/Field";
import { InlineAlert } from "@/components/ui/InlineAlert";
import { DrawingsSkeleton } from "@/components/skeletons/PageSkeletons";
import { ConfirmDialog } from "@/components/ui/Modal";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusChip } from "@/components/ui/StatusChip";
import { Table } from "@/components/ui/Table";
import { useToast } from "@/components/ui/Toast";
import type { DrawingDto, RevisionDto } from "@/contracts";
import { useDoors } from "@/hooks/use-doors";
import { useDrawings, useRevisionAction, useUploadRevision } from "@/hooks/use-drawings";
import { useSession } from "@/hooks/use-session";
import { formatDateTime, REVISION_STATUS_LABEL, REVISION_STATUS_TONE } from "@/lib/domain";
import { ApiError, errorText } from "@/services/api-response";
import { revisionFileUrl, type RevisionAction } from "@/services/drawings.service";
import styles from "./DrawingsView.module.css";

const MAX_BYTES = 5 * 1024 * 1024;
const NEW = "__new__";
const formatSize = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

export function DrawingsView() {
  const { id: projectId } = useParams<{ id: string }>();
  const { data: drawings, isPending, error } = useDrawings(projectId);

  return (
    <>
      <PageHeader
        title="Drawings & revision control"
        description="Every upload becomes a new, immutable revision (Rev A → Rev B …). Earlier revisions stay available. Only an explicitly approved revision can be released for manufacturing."
      />
      <div className={styles.stack}>
        <UploadCard projectId={projectId} drawings={drawings ?? []} />

        {isPending ? (
          <DrawingsSkeleton />
        ) : error || !drawings ? (
          <InlineAlert tone="danger" title="Could not load drawings">
            {errorText(error)}
          </InlineAlert>
        ) : drawings.length === 0 ? (
          <Card>
            <EmptyState icon={<FileUp size={22} aria-hidden />} title="No drawings yet" description="Upload a PDF, PNG or JPEG above to create Rev A." />
          </Card>
        ) : (
          drawings.map((d) => <DrawingCard key={d.id} drawing={d} projectId={projectId} />)
        )}
      </div>
    </>
  );
}

function UploadCard({ projectId, drawings }: { projectId: string; drawings: DrawingDto[] }) {
  const toast = useToast();
  const { can } = useSession();
  const { data: doors } = useDoors(projectId);
  const upload = useUploadRevision(projectId);
  const [target, setTarget] = useState<string>(NEW);
  const [title, setTitle] = useState("");
  const [doorId, setDoorId] = useState("");
  const [note, setNote] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const isNew = target === NEW || drawings.length === 0;
  const error = upload.error instanceof ApiError ? upload.error : null;
  const fields = error?.fields ?? {};

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!file) return;
    setProgress(0);
    upload.mutate(
      { input: { file, note, ...(isNew ? { title, doorId: doorId || undefined } : { drawingId: target }) }, onProgress: setProgress },
      {
        onSuccess: (rev) => {
          toast.success(`Revision ${rev.revisionCode} uploaded. Earlier revisions were kept.`);
          setFile(null);
          setNote("");
          setTitle("");
          setTarget(NEW);
          setDoorId("");
        },
        onError: (err) => toast.error(errorText(err)),
        onSettled: () => setProgress(null),
      },
    );
  }

  return (
    <Card title="Upload a drawing revision" description="PDF, PNG or JPEG up to 5 MB. Files are stored in a non-public folder and served only to signed-in users.">
      <form onSubmit={submit} className={styles.uploadForm} noValidate>
        {error && !Object.keys(fields).length ? <InlineAlert tone="danger">{error.message}</InlineAlert> : null}
        <div className={styles.uploadGrid}>
          <Select
            label="Drawing"
            value={drawings.length === 0 ? NEW : target}
            onChange={(e) => setTarget(e.target.value)}
            disabled={drawings.length === 0}
            options={[{ value: NEW, label: "New drawing…" }, ...drawings.map((d) => ({ value: d.id, label: `${d.title} — add next revision` }))]}
          />
          {isNew ? (
            <>
              <Input label="New drawing title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} required error={fields.title?.[0]} placeholder="e.g. Level 1 Door Plan" />
              <Select
                label="Related door (optional)"
                value={doorId}
                onChange={(e) => setDoorId(e.target.value)}
                placeholder="Whole project"
                options={(doors ?? []).map((d) => ({ value: d.id, label: d.reference }))}
              />
            </>
          ) : null}
          <Input label="Revision note (optional)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} wrapperClassName={styles.wide} />
        </div>
        <FileUpload label="Drawing file" accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg" maxBytes={MAX_BYTES} file={file} onChange={setFile} progress={progress} disabled={upload.isPending} error={fields.file?.[0]} />
        <div className={styles.uploadActions}>
          <Button type="submit" icon={<FileUp size={16} aria-hidden />} loading={upload.isPending} disabled={!can.edit || !file || (isNew && title.trim().length < 2)}>
            Upload revision
          </Button>
        </div>
      </form>
    </Card>
  );
}

function DrawingCard({ drawing, projectId }: { drawing: DrawingDto; projectId: string }) {
  const toast = useToast();
  const { can } = useSession();
  const act = useRevisionAction(projectId);
  const [pending, setPending] = useState<{ revision: RevisionDto; action: RevisionAction } | null>(null);
  // Spinner only on the button that was pressed, not on every button in the table.
  const busy = (revisionId: string, action: RevisionAction) =>
    act.isPending && act.variables?.revisionId === revisionId && act.variables.action === action;

  function run(revision: RevisionDto, action: RevisionAction, message: string) {
    act.mutate(
      { revisionId: revision.id, action },
      {
        onSuccess: () => toast.success(message),
        onError: (e) => toast.error(errorText(e)),
        onSettled: () => setPending(null),
      },
    );
  }

  return (
    <Card
      title={drawing.title}
      description={drawing.doorReference ? `Related door ${drawing.doorReference} · ${drawing.revisions.length} revision(s)` : `Whole project · ${drawing.revisions.length} revision(s)`}
      flush
    >
      <Table caption={`${drawing.title} revisions`}>
        <thead>
          <tr>
            <th>Rev</th>
            <th>File</th>
            <th>Uploaded</th>
            <th>Note</th>
            <th>Status</th>
            <th>Reviewer</th>
            <th>Manufacturing release</th>
            <th>
              <span className={styles.srOnly}>Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {drawing.revisions.map((r, i) => (
            <tr key={r.id}>
              <td>
                <strong className={styles.rev}>{r.revisionCode}</strong>
                {i === 0 ? <span className={styles.latest}>latest</span> : null}
              </td>
              <td>
                <div className={styles.file}>
                  <a href={revisionFileUrl(r.id, true)} target="_blank" rel="noopener noreferrer" aria-label={`View ${r.originalFileName}`}>
                    {r.originalFileName}
                  </a>
                  <span className={styles.size}>{formatSize(r.sizeBytes)}</span>
                  <span className={styles.fileLinks}>
                    <a href={revisionFileUrl(r.id, true)} target="_blank" rel="noopener noreferrer">
                      <Eye size={13} aria-hidden /> View
                    </a>
                    <a href={revisionFileUrl(r.id)} download>
                      <Download size={13} aria-hidden /> Download
                    </a>
                  </span>
                </div>
              </td>
              <td>
                {formatDateTime(r.createdAt)}
                {r.uploadedByName ? <span className={styles.sub}>{r.uploadedByName}</span> : null}
              </td>
              <td>{r.note ?? "—"}</td>
              <td>
                <StatusChip tone={REVISION_STATUS_TONE[r.status]}>{REVISION_STATUS_LABEL[r.status]}</StatusChip>
              </td>
              <td>
                {r.reviewerName ?? "—"}
                {r.reviewedAt ? <span className={styles.sub}>{formatDateTime(r.reviewedAt)}</span> : null}
              </td>
              <td>
                {r.releasedAt ? (
                  <>
                    <StatusChip tone="primary">Released for Manufacturing</StatusChip>
                    <span className={styles.sub}>
                      {formatDateTime(r.releasedAt)}
                      {r.releasedByName ? ` · ${r.releasedByName}` : ""}
                    </span>
                  </>
                ) : r.status === "APPROVED" ? (
                  <span className={styles.sub}>Approved — ready to release</span>
                ) : (
                  <span className={styles.blocked}>Blocked until approved</span>
                )}
              </td>
              <td>
                <div className={styles.actions}>
                  {r.status === "DRAFT" ? (
                    <Button size="sm" variant="secondary" icon={<Send size={14} aria-hidden />} onClick={() => run(r, "submit", `Revision ${r.revisionCode} submitted for review.`)} loading={busy(r.id, "submit")} disabled={!can.edit || act.isPending}>
                      Submit for review
                    </Button>
                  ) : null}
                  {r.status === "UNDER_REVIEW" ? (
                    <>
                      <Button size="sm" icon={<Check size={14} aria-hidden />} onClick={() => run(r, "approve", `Revision ${r.revisionCode} approved.`)} loading={busy(r.id, "approve")} disabled={!can.approve || act.isPending} title={can.approve ? undefined : "Reviewer role required"}>
                        Approve
                      </Button>
                      <Button size="sm" variant="danger" icon={<X size={14} aria-hidden />} onClick={() => run(r, "reject", `Revision ${r.revisionCode} rejected.`)} loading={busy(r.id, "reject")} disabled={!can.approve || act.isPending}>
                        Reject
                      </Button>
                    </>
                  ) : null}
                  {r.status === "APPROVED" && !r.releasedAt ? (
                    <Button size="sm" icon={<PackageCheck size={14} aria-hidden />} onClick={() => setPending({ revision: r, action: "release" })} disabled={!can.approve || act.isPending} title={can.approve ? undefined : "Reviewer role required"}>
                      Release
                    </Button>
                  ) : null}
                  {r.status !== "APPROVED" && r.status !== "REJECTED" ? (
                    <Button size="sm" variant="ghost" disabled aria-label="Release is blocked until this revision is approved" title="Release is blocked until this revision is approved">
                      <PackageCheck size={14} aria-hidden /> Release
                    </Button>
                  ) : null}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </Table>
      <p className={styles.immutable}>Approved and rejected revisions are immutable — upload a new revision to change a drawing.</p>

      <ConfirmDialog
        open={pending !== null}
        title={`Release Rev ${pending?.revision.revisionCode ?? ""} for manufacturing?`}
        message="This marks the approved revision as Released for Manufacturing in this app. It does not create a manufacturing order or change anything in Odoo."
        confirmLabel="Release revision"
        loading={act.isPending}
        onCancel={() => setPending(null)}
        onConfirm={() => pending && run(pending.revision, "release", `Revision ${pending.revision.revisionCode} released for manufacturing.`)}
      />
    </Card>
  );
}
