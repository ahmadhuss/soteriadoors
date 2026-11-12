"use client";

import { useParams } from "next/navigation";
import { useState } from "react";
import { ArrowRight, Check, Pencil } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { InlineAlert } from "@/components/ui/InlineAlert";
import { ProjectOverviewSkeleton } from "@/components/skeletons/PageSkeletons";
import { StatusChip } from "@/components/ui/StatusChip";
import type { ProjectDetailDto } from "@/contracts";
import { useProject } from "@/hooks/use-projects";
import { useSession } from "@/hooks/use-session";
import { formatDate, SPEC_STATUS_LABEL, SPEC_STATUS_TONE, SYNC_STATE_LABEL, type Tone } from "@/lib/domain";
import { errorText } from "@/services/api-response";
import { ProjectFormModal } from "./ProjectFormModal";
import styles from "./ProjectOverview.module.css";

interface Step {
  key: string;
  title: string;
  summary: string;
  href: string;
  cta: string;
  done: boolean;
  chip: { tone: Tone; label: string };
}

function buildSteps(p: ProjectDetailDto, base: string): Step[] {
  const w = p.workflow;
  const specDone = w.specification.status === "APPROVED";
  const doorsDone = w.doors.total > 0 && w.doors.approved === w.doors.total;
  const drawingsDone = w.drawings.releasedRevisions > 0;
  const costingDone = w.costing.saved && w.costing.componentLines > 0;
  const quoteDone = w.quotations.total > 0;
  return [
    {
      key: "spec",
      title: "1 · Specification review",
      summary: w.specification.status
        ? `${w.specification.extractionMode === "RULE_BASED" ? "Rule-based extraction" : "AI extraction"} — latest draft: ${SPEC_STATUS_LABEL[w.specification.status]}`
        : "Paste specification text and extract a draft for human review.",
      href: `${base}/specifications`,
      cta: w.specification.status ? "Review" : "Start",
      done: specDone,
      chip: w.specification.status
        ? { tone: SPEC_STATUS_TONE[w.specification.status], label: SPEC_STATUS_LABEL[w.specification.status] }
        : { tone: "neutral", label: "Not started" },
    },
    {
      key: "doors",
      title: "2 · Door & hardware schedule",
      summary: `${w.doors.total} door line(s), ${w.doors.units} unit(s) · ${w.doors.approved} approved`,
      href: `${base}/doors`,
      cta: "Open schedule",
      done: doorsDone,
      chip: doorsDone ? { tone: "success", label: "Approved" } : w.doors.total ? { tone: "warning", label: `${w.doors.total - w.doors.approved} in draft` } : { tone: "neutral", label: "Empty" },
    },
    {
      key: "drawings",
      title: "3 · Drawings & revisions",
      summary: `${w.drawings.total} drawing(s) · ${w.drawings.approvedRevisions} approved revision(s) · ${w.drawings.releasedRevisions} released`,
      href: `${base}/drawings`,
      cta: "Open drawings",
      done: drawingsDone,
      chip: drawingsDone ? { tone: "success", label: "Released" } : w.drawings.total ? { tone: "warning", label: "Not released" } : { tone: "neutral", label: "None" },
    },
    {
      key: "costing",
      title: "4 · Preliminary BOM & costing",
      summary: w.costing.saved ? `${w.costing.componentLines} component line(s) · estimate saved` : "No saved estimate yet (preliminary — not an approved manufacturing BOM).",
      href: `${base}/costing`,
      cta: "Open costing",
      done: costingDone,
      chip: costingDone ? { tone: "success", label: "Saved" } : { tone: "neutral", label: "Not saved" },
    },
    {
      key: "quote",
      title: "5 · Draft quotation",
      summary: quoteDone
        ? `${w.quotations.total} quotation(s) · latest ${w.quotations.latestReference} (${w.quotations.latestSyncState ? SYNC_STATE_LABEL[w.quotations.latestSyncState] : ""})`
        : "Review the totals, then create a draft quotation (saved locally unless Odoo is connected).",
      href: `${base}/quotation`,
      cta: "Prepare quotation",
      done: quoteDone,
      chip: quoteDone ? { tone: "warning", label: w.quotations.latestSyncState ? SYNC_STATE_LABEL[w.quotations.latestSyncState] : "Draft" } : { tone: "neutral", label: "Not created" },
    },
  ];
}

export function ProjectOverview() {
  const { id } = useParams<{ id: string }>();
  const { data: project, isPending, error } = useProject(id);
  const { can } = useSession();
  const [editing, setEditing] = useState(false);

  if (isPending) return <ProjectOverviewSkeleton />;
  if (error || !project) return <InlineAlert tone="danger">{errorText(error)}</InlineAlert>;

  const steps = buildSteps(project, `/projects/${id}`);
  const current = steps.findIndex((s) => !s.done);

  return (
    <div className={styles.layout}>
      <Card title="Workflow" description="Project → Specification → Doors → Drawings → Costing → Draft quotation. Nothing is approved automatically.">
        <ol className={styles.steps}>
          {steps.map((s, i) => (
            <li key={s.key} className={`${styles.step} ${s.done ? styles.done : i === current ? styles.current : ""}`}>
              <span className={styles.marker} aria-hidden>
                {s.done ? <Check size={16} /> : i + 1}
              </span>
              <div className={styles.stepBody}>
                <div className={styles.stepHead}>
                  <h3 className={styles.stepTitle}>{s.title}</h3>
                  <StatusChip tone={s.chip.tone}>{s.chip.label}</StatusChip>
                </div>
                <p className={styles.stepSummary}>{s.summary}</p>
              </div>
              <Button href={s.href} variant={i === current ? "primary" : "secondary"} size="sm" icon={<ArrowRight size={14} aria-hidden />}>
                {s.cta}
              </Button>
            </li>
          ))}
        </ol>
      </Card>

      <Card
        title="Project details"
        actions={
          <Button variant="secondary" size="sm" icon={<Pencil size={14} aria-hidden />} onClick={() => setEditing(true)} disabled={!can.edit}>
            Edit
          </Button>
        }
      >
        <dl className={styles.details}>
          <div>
            <dt>Reference</dt>
            <dd>{project.reference}</dd>
          </div>
          <div>
            <dt>Customer</dt>
            <dd>{project.customer}</dd>
          </div>
          <div>
            <dt>Location</dt>
            <dd>{project.location ?? "—"}</dd>
          </div>
          <div>
            <dt>Start date</dt>
            <dd>{formatDate(project.startDate)}</dd>
          </div>
          <div>
            <dt>Target date</dt>
            <dd>{formatDate(project.targetDate)}</dd>
          </div>
          <div className={styles.wide}>
            <dt>Description</dt>
            <dd>{project.description ?? "—"}</dd>
          </div>
        </dl>
      </Card>

      <ProjectFormModal open={editing} onClose={() => setEditing(false)} project={project} />
    </div>
  );
}
