"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { FilePlus2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { InlineAlert } from "@/components/ui/InlineAlert";
import { ListSkeleton, QuotationReviewSkeleton } from "@/components/skeletons/PageSkeletons";
import { ConfirmDialog } from "@/components/ui/Modal";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusChip } from "@/components/ui/StatusChip";
import { Table } from "@/components/ui/Table";
import { TechnicalNotice } from "@/components/ui/TechnicalNotice";
import { useToast } from "@/components/ui/Toast";
import type { QuotationDto, QuotationPreviewDto } from "@/contracts";
import { useSession } from "@/hooks/use-session";
import { useCreateDraftQuotation, useQuotationPreview, useQuotations, useReconcileQuotation } from "@/hooks/use-quotations";
import { formatDateTime, QUOTATION_MODE_LABEL, SYNC_STATE_LABEL, SYNC_STATE_TONE } from "@/lib/domain";
import { formatMoney } from "@/lib/money";
import { errorText } from "@/services/api-response";
import styles from "./QuotationView.module.css";

export function QuotationView() {
  const { id: projectId } = useParams<{ id: string }>();
  const { data: preview, isPending, error } = useQuotationPreview(projectId);
  const quotations = useQuotations(projectId);

  return (
    <>
      <PageHeader
        title="Draft quotation"
        description="Review the lines below, then create a draft quotation. A draft is never confirmed, and no stock, purchase or manufacturing action is triggered."
      />
      <div className={styles.stack}>
        {isPending ? (
          <QuotationReviewSkeleton />
        ) : error || !preview ? (
          <InlineAlert tone="danger" title="Could not load the quotation review">
            {errorText(error)}
          </InlineAlert>
        ) : (
          <ReviewCard preview={preview} projectId={projectId} />
        )}

        <Card title="Quotations for this project" description="Local records and their sync state" flush>
          {quotations.isPending ? (
            <ListSkeleton rows={2} />
          ) : quotations.error || !quotations.data ? (
            <div className={styles.pad}>
              <InlineAlert tone="danger">{errorText(quotations.error)}</InlineAlert>
            </div>
          ) : quotations.data.length === 0 ? (
            <p className={styles.empty}>No quotations created yet.</p>
          ) : (
            <ul className={styles.quoteList}>
              {quotations.data.map((q) => (
                <QuotationRow key={q.id} quotation={q} projectId={projectId} />
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}

function ReviewCard({ preview, projectId }: { preview: QuotationPreviewDto; projectId: string }) {
  const toast = useToast();
  const { can } = useSession();
  const create = useCreateDraftQuotation(projectId);
  const [confirming, setConfirming] = useState(false);
  const [result, setResult] = useState<{ message: string; duplicate: boolean; reference: string; uncertain: boolean } | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const blocked = preview.issues.length > 0;
  const isLocal = preview.mode === "LOCAL";

  function submit() {
    setResult(null);
    setFailure(null);
    create.mutate(undefined, {
      onSuccess: (r) => {
        setConfirming(false);
        const uncertain = r.quotation.syncState === "NEEDS_RECONCILIATION";
        setResult({ message: r.message, duplicate: r.duplicate, reference: r.quotation.reference, uncertain });
        toast[uncertain ? "error" : r.duplicate ? "info" : "success"](r.message);
      },
      onError: (e) => {
        setConfirming(false);
        setFailure(errorText(e));
        toast.error(errorText(e));
      },
    });
  }

  return (
    <Card title="Review before creating" description={`Customer: ${preview.customerName} · Project ${preview.projectReference}`}>
      <div className={styles.review}>
        {isLocal ? (
          <InlineAlert tone="brand" title="Odoo is not connected">
            Creating a draft quotation saves a <strong>local QT-… record</strong> in Atome that stays <strong>not synced</strong>. No Odoo record is created.
          </InlineAlert>
        ) : (
          <InlineAlert tone="info" title="Live mode — Odoo">
            A <strong>draft sale.order</strong> will be created in Odoo using mapped product IDs. It will not be confirmed, and no stock reservation or manufacturing order is created.
          </InlineAlert>
        )}

        {preview.excluded.length > 0 ? (
          <InlineAlert tone="info" title={`Not included in this quotation (${preview.excluded.length})`}>
            {preview.excluded.map((d) => d.reference).join(", ")} {preview.excluded.length === 1 ? "is" : "are"} not approved yet. Approve {preview.excluded.length === 1 ? "it" : "them"} to quote {preview.excluded.length === 1 ? "it" : "them"} later.
          </InlineAlert>
        ) : null}

        {blocked ? (
          <InlineAlert tone="warning" title="Not ready to quote yet">
            <ul className={styles.issues}>
              {preview.issues.map((i) => (
                <li key={i}>{i}</li>
              ))}
            </ul>
            <p>
              Go to <Link href={`/projects/${projectId}/specifications`}>Specifications</Link>, <Link href={`/projects/${projectId}/doors`}>Doors</Link> or <Link href={`/projects/${projectId}/costing`}>Costing</Link> to resolve this.
            </p>
          </InlineAlert>
        ) : null}

        {preview.lines.length > 0 ? (
          <Table caption="Quotation lines" dense>
            <thead>
              <tr>
                <th>Door line</th>
                <th className="num">Qty</th>
                <th className="num">Unit selling price</th>
                <th className="num">Line total</th>
              </tr>
            </thead>
            <tbody>
              {preview.lines.map((l) => (
                <tr key={l.doorId}>
                  <td>{l.description}</td>
                  <td className="num">{l.qty}</td>
                  <td className="num">{formatMoney(l.unitPrice)}</td>
                  <td className="num">{formatMoney(l.lineTotal)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={3}>Subtotal (USD)</td>
                <td className="num">{formatMoney(preview.subtotal)}</td>
              </tr>
            </tfoot>
          </Table>
        ) : null}

        <TechnicalNotice indicative />

        {failure ? (
          <InlineAlert tone="danger" title="Not created in Odoo">
            {failure} The quotation is saved in Atome as failed, so you can fix the problem and press Prepare Quotation again.
          </InlineAlert>
        ) : null}

        {result ? (
          <InlineAlert
            tone={result.uncertain ? "warning" : result.duplicate ? "info" : "success"}
            title={result.uncertain ? `Check Odoo for ${result.reference}` : result.duplicate ? `Existing quotation ${result.reference}` : `Created ${result.reference}`}
          >
            {result.message}
          </InlineAlert>
        ) : null}

        <div className={styles.actions}>
          <Button variant="secondary" href={`/projects/${projectId}/costing`}>
            Back to costing
          </Button>
          <Button icon={<FilePlus2 size={16} aria-hidden />} onClick={() => setConfirming(true)} disabled={!can.edit || blocked || create.isPending} loading={create.isPending}>
            Prepare Quotation
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={confirming}
        title="Create draft quotation?"
        confirmLabel="Create Draft Quotation"
        loading={create.isPending}
        onCancel={() => setConfirming(false)}
        onConfirm={submit}
        message={
          <div className={styles.confirm}>
            <p>
              <strong>{preview.customerName}</strong> · {preview.lines.length} line(s) · {preview.lines.reduce((n, l) => n + l.qty, 0)} unit(s)
            </p>
            <ul>
              {preview.lines.map((l) => (
                <li key={l.doorId}>
                  {l.reference}: {l.qty} × {formatMoney(l.unitPrice)} = {formatMoney(l.lineTotal)}
                </li>
              ))}
            </ul>
            <p className={styles.total}>Subtotal {formatMoney(preview.subtotal)}</p>
            <p>{isLocal ? "A local draft will be saved in Atome (not synced). Nothing is sent to Odoo." : "A draft sale.order will be created in Odoo. It will not be confirmed."} Submitting twice is safe: an identical quotation is never duplicated.</p>
          </div>
        }
      />
    </Card>
  );
}

function QuotationRow({ quotation: q, projectId }: { quotation: QuotationDto; projectId: string }) {
  const toast = useToast();
  const { can } = useSession();
  const reconcile = useReconcileQuotation(projectId);

  function doReconcile() {
    reconcile.mutate(q.id, {
      onSuccess: (r) => toast.info(r.message),
      onError: (e) => toast.error(errorText(e)),
    });
  }

  return (
    <li className={styles.quote}>
      <div className={styles.quoteHead}>
        <div>
          <strong className={styles.ref}>{q.reference}</strong>
          <span className={styles.sub}>
            {formatDateTime(q.createdAt)}
            {q.createdByName ? ` · ${q.createdByName}` : ""}
          </span>
        </div>
        <div className={styles.chips}>
          <StatusChip tone={q.mode === "LOCAL" ? "primary" : "info"}>{QUOTATION_MODE_LABEL[q.mode]}</StatusChip>
          <StatusChip tone={SYNC_STATE_TONE[q.syncState]}>{SYNC_STATE_LABEL[q.syncState]}</StatusChip>
          <strong>{formatMoney(q.subtotal)}</strong>
        </div>
      </div>
      <p className={styles.sub}>
        {q.lines.length} line(s) · {q.status === "DRAFT" ? "Draft" : q.status === "FAILED" ? "Failed" : "Pending"}
        {q.odooOrderId ? ` · Odoo ${q.odooModel} #${q.odooOrderId}` : q.mode === "LOCAL" ? " · Not in Odoo" : ""}
      </p>
      {q.lastSyncError ? (
        <InlineAlert
          tone={q.syncState === "NEEDS_RECONCILIATION" ? "warning" : "danger"}
          title={q.syncState === "NEEDS_RECONCILIATION" ? "Manual reconciliation needed" : "Sync failed"}
          action={
            q.syncState === "NEEDS_RECONCILIATION" ? (
              <Button size="sm" variant="secondary" icon={<RefreshCw size={14} aria-hidden />} onClick={doReconcile} loading={reconcile.isPending} disabled={!can.edit}>
                Check Odoo
              </Button>
            ) : undefined
          }
        >
          {q.lastSyncError}
          {q.syncState === "NEEDS_RECONCILIATION" ? " Do not retry blindly — check whether the order already exists in Odoo." : ""}
        </InlineAlert>
      ) : null}
    </li>
  );
}
