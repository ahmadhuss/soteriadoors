"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useId, useRef, useState, type ChangeEvent } from "react";
import { Bot, CheckCircle2, FileText, Save, Undo2, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Textarea } from "@/components/ui/Field";
import { InlineAlert } from "@/components/ui/InlineAlert";
import { ReviewSkeleton } from "@/components/skeletons/PageSkeletons";
import { ConfirmDialog, Modal } from "@/components/ui/Modal";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusChip } from "@/components/ui/StatusChip";
import { TechnicalNotice } from "@/components/ui/TechnicalNotice";
import { useToast } from "@/components/ui/Toast";
import type { ExtractedDraft, ExtractionMethod, SpecificationDto } from "@/contracts";
import {
  useApproveSchedule,
  useApproveSpecDoor,
  useExtractionMethods,
  useExtractRequirements,
  useLatestSpecification,
  useReturnSpecification,
  useSaveDraft,
} from "@/hooks/use-specification";
import { useHydrated } from "@/hooks/use-hydrated";
import { useSession } from "@/hooks/use-session";
import { formatDateTime, SPEC_STATUS_LABEL, SPEC_STATUS_TONE } from "@/lib/domain";
import { SAMPLE_SPEC_TEXT } from "@/lib/sample-spec";
import { ApiError, errorText } from "@/services/api-response";
import { DraftEditor } from "./DraftEditor";
import styles from "./SpecificationView.module.css";

const MAX_TEXT = 20_000;

function draftProblems(draft: ExtractedDraft): string[] {
  const problems: string[] = [];
  if (draft.doors.length === 0) problems.push("Add at least one door.");
  const seen = new Set<string>();
  draft.doors.forEach((d, i) => {
    const ref = d.reference.trim().toUpperCase();
    const name = d.reference.trim() || `Door ${i + 1}`;
    if (!ref) problems.push(`${name}: door mark is required.`);
    else if (seen.has(ref)) problems.push(`${name}: duplicate door mark.`);
    seen.add(ref);
    if (!d.quantity) problems.push(`${name}: quantity is required.`);
    if (!d.heightMm || !d.widthMm) problems.push(`${name}: height and width are required.`);
  });
  return problems;
}

function messageFor(error: unknown) {
  if (error instanceof ApiError) {
    const first = Object.values(error.fields)[0]?.[0];
    return first ? `${error.message}: ${first}` : error.message;
  }
  return errorText(error);
}

export function SpecificationView() {
  const { id: projectId } = useParams<{ id: string }>();
  const toast = useToast();
  const { can } = useSession();
  const { data: spec, isPending, error } = useLatestSpecification(projectId);
  const extract = useExtractRequirements(projectId);
  const methods = useExtractionMethods();
  const [text, setText] = useState("");
  const [chosen, setChosen] = useState<ExtractionMethod | null>(null);

  // AI is the default when it is configured; rule-based is always available.
  const hydrated = useHydrated();
  const aiAvailable = hydrated && (methods.data?.ai.available ?? false);
  // Radios in the same document share a group by name; Next keeps earlier pages mounted (hidden), so the name must be unique.
  const methodGroup = `method-${useId()}`;
  const method: ExtractionMethod = chosen === "rules" ? "rules" : chosen === "ai" && aiAvailable ? "ai" : aiAvailable ? "ai" : "rules";

  const fileInput = useRef<HTMLInputElement>(null);

  /** Reads a plain-text specification in the browser and puts it in the textarea (nothing is uploaded yet). */
  async function loadTextFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow picking the same file again
    if (!file) return;
    if (!/\.txt$/i.test(file.name) && file.type !== "text/plain") {
      toast.error("Choose a plain-text (.txt) file. PDF and CAD files are not parsed.");
      return;
    }
    if (file.size > 200_000) {
      toast.error("That file is too large. Specification text is limited to 20,000 characters.");
      return;
    }
    const content = (await file.text()).replace(/\u0000/g, "");
    if (content.length > MAX_TEXT) {
      toast.error(`The file has ${content.length.toLocaleString()} characters; the limit is ${MAX_TEXT.toLocaleString()}.`);
      return;
    }
    setText(content);
    toast.info(`Loaded ${file.name}. Review the text, then extract.`);
  }

  function runExtraction() {
    extract.mutate({ sourceText: text, method }, {
      onSuccess: (result) => toast.success(`${result.extractionLabel}. ${result.draft.doors.length} draft door(s) need human review.`),
      onError: (e) => toast.error(messageFor(e)),
    });
  }

  const fieldError = extract.error instanceof ApiError ? extract.error.fields.sourceText?.[0] : undefined;

  return (
    <>
      <PageHeader
        title="Specification review"
        description="Paste text from an architectural or door specification. Extraction produces a draft that a human must review — nothing is approved automatically."
      />

      <div className={styles.stack}>
        <TechnicalNotice />

        <Card
          title="1 · Specification text"
          description="Plain text only — PDF and CAD files are not parsed. Choose how the requirements are extracted."
        >
          <div className={styles.inputPanel}>
            <fieldset className={styles.methods} disabled={extract.isPending}>
              <legend className={styles.methodsLegend}>Extraction method</legend>
              <label className={`${styles.method} ${method === "rules" ? styles.methodOn : ""}`}>
                <input type="radio" name={methodGroup} value="rules" checked={method === "rules"} onChange={() => setChosen("rules")} />
                <span className={styles.methodText}>
                  <strong>Rule-based</strong>
                  <small>Deterministic and offline. Reads simple phrasing such as “Door D-101, 4 units, 2100 x 900mm”. Nothing leaves Atome.</small>
                </span>
              </label>
              <label className={`${styles.method} ${method === "ai" ? styles.methodOn : ""} ${!aiAvailable ? styles.methodOff : ""}`}>
                <input type="radio" name={methodGroup} value="ai" checked={method === "ai"} onChange={() => setChosen("ai")} disabled={!aiAvailable} />
                <span className={styles.methodText}>
                  <strong>
                    AI-assisted
                  </strong>
                  <small>
                    {aiAvailable
                      ? `Understands free-form wording and tables written as text (model ${methods.data?.ai.model}).`
                      : methods.isPending
                        ? "Checking availability…"
                        : "Not configured — an administrator needs to add the AI API key on the server."}
                  </small>
                </span>
              </label>
            </fieldset>
            {method === "ai" ? (
              <InlineAlert tone="warning" title="Text is sent to the AI provider">
                The specification text leaves Atome for processing. Do not include confidential client information unless your organisation has approved it. The result is checked against a strict structure but still needs your review.
              </InlineAlert>
            ) : null}
            <Textarea
              label="Specification text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={7}
              maxLength={MAX_TEXT}
              placeholder="Paste specification text, e.g. “Door D-101, 4 units, 2100 x 900mm, 60 minutes…”"
              error={fieldError}
              hint={`${text.length.toLocaleString()} / ${MAX_TEXT.toLocaleString()} characters`}
            />
            <div className={styles.inputActions}>
              <input ref={fileInput} type="file" accept=".txt,text/plain" onChange={loadTextFile} hidden aria-label="Load a specification text file" />
              <Button variant="secondary" icon={<FileText size={16} aria-hidden />} onClick={() => fileInput.current?.click()} disabled={extract.isPending}>
                Load text file
              </Button>
              <Button variant="secondary" onClick={() => setText(SAMPLE_SPEC_TEXT)} disabled={extract.isPending}>
                Use sample text
              </Button>
              <Button icon={<Wand2 size={16} aria-hidden />} onClick={runExtraction} loading={extract.isPending} disabled={!can.edit || text.trim().length < 10}>
                Extract Requirements
              </Button>
            </div>
            {!can.edit ? <p className={styles.muted}>You do not have permission to extract requirements.</p> : null}
          </div>
        </Card>

        {isPending ? (
          <ReviewSkeleton />
        ) : error ? (
          <InlineAlert tone="danger" title="Could not load the specification">
            {errorText(error)}
          </InlineAlert>
        ) : spec ? (
          <ReviewPanel key={`${spec.id}:${spec.status}:${spec.reviewedAt ?? ""}`} spec={spec} projectId={projectId} />
        ) : (
          <Card>
            <p className={styles.muted}>
              <Bot size={16} aria-hidden className={styles.inlineIcon} /> No draft yet. Paste text above and choose <strong>Extract Requirements</strong>.
            </p>
          </Card>
        )}
      </div>
    </>
  );
}

function ReviewPanel({ spec, projectId }: { spec: SpecificationDto; projectId: string }) {
  const toast = useToast();
  const { can } = useSession();
  const saveDraft = useSaveDraft(projectId);
  const approve = useApproveSchedule(projectId);
  const approveDoor = useApproveSpecDoor(projectId);
  const returnSpec = useReturnSpecification(projectId);

  const [draft, setDraft] = useState<ExtractedDraft>(spec.draft);
  const [dirty, setDirty] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [returning, setReturning] = useState(false);
  const [note, setNote] = useState("");

  const approved = spec.status === "APPROVED";
  const readOnly = approved || !can.edit;
  const problems = draftProblems(draft);
  const busy = saveDraft.isPending || approve.isPending || approveDoor.isPending || returnSpec.isPending;
  const approvedRefs = spec.approvedDoors ?? [];
  const approvedCount = draft.doors.filter((d) => approvedRefs.includes(d.reference)).length;
  const pendingCount = draft.doors.length - approvedCount;
  const isRules = spec.extractionMode === "RULE_BASED";

  const change = (next: ExtractedDraft) => {
    setDraft(next);
    setDirty(true);
  };

  function save() {
    saveDraft.mutate(
      { id: spec.id, draft },
      {
        onSuccess: () => {
          setDirty(false);
          toast.success("Draft saved. It still needs human review.");
        },
        onError: (e) => toast.error(messageFor(e)),
      },
    );
  }

  function doApproveDoor(reference: string) {
    approveDoor.mutate(
      { id: spec.id, reference, draft },
      {
        onSuccess: (r) => {
          setDirty(false);
          toast.success(r.complete ? `Door ${reference} approved — the whole schedule is now approved.` : `Door ${reference} approved (${r.approved} of ${r.total}). The other doors stay pending.`);
        },
        onError: (e) => toast.error(messageFor(e)),
      },
    );
  }

  function doApprove() {
    approve.mutate(
      { id: spec.id, draft },
      {
        onSuccess: () => {
          setConfirming(false);
          toast.success("Reviewed schedule approved. The door schedule was created.");
        },
        onError: (e) => {
          setConfirming(false);
          toast.error(messageFor(e));
        },
      },
    );
  }

  function doReturn() {
    returnSpec.mutate(
      { id: spec.id, note },
      {
        onSuccess: () => {
          setReturning(false);
          setNote("");
          toast.info("Draft returned for changes.");
        },
        onError: (e) => toast.error(messageFor(e)),
      },
    );
  }

  return (
    <>
      <Card
        title="2 · Review the extracted draft"
        actions={
          <div className={styles.chips}>
            <StatusChip tone={isRules ? "primary" : "info"}>{spec.extractionLabel}</StatusChip>
            {!approved && approvedCount > 0 ? <StatusChip tone="info">{`${approvedCount} of ${draft.doors.length} doors approved`}</StatusChip> : null}
            <StatusChip tone={SPEC_STATUS_TONE[spec.status]}>{SPEC_STATUS_LABEL[spec.status]}</StatusChip>
          </div>
        }
      >
        <div className={styles.review}>
          {approved ? (
            <InlineAlert
              tone="success"
              title="Schedule approved"
              action={
                <Button href={`/projects/${projectId}/doors`} size="sm" variant="secondary">
                  View door schedule
                </Button>
              }
            >
              Approved by {spec.reviewerName ?? "a reviewer"} on {formatDateTime(spec.reviewedAt)}. Extract a new draft above to make further changes.
            </InlineAlert>
          ) : (
            <InlineAlert tone="warning" title="Needs Human Review">
              This draft is not approved. Check every value against the source text, resolve flagged items, then approve — or return it for changes. {isRules ? "No AI model was used." : "AI output is untrusted until you verify it."}
            </InlineAlert>
          )}
          {spec.status === "RETURNED" && spec.reviewNote ? (
            <InlineAlert tone="danger" title={`Returned for changes by ${spec.reviewerName ?? "a reviewer"}`}>
              {spec.reviewNote}
            </InlineAlert>
          ) : null}
          {spec.draft.ambiguities.length > 0 ? (
            <div className={styles.ambiguities}>
              <h3>Detected ambiguities</h3>
              <ul>
                {spec.draft.ambiguities.map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className={styles.split}>
            <section aria-labelledby="orig-heading" className={styles.source}>
              <h3 id="orig-heading" className={styles.paneTitle}>
                Original text
              </h3>
              <pre className={styles.sourceText}>{spec.sourceText}</pre>
              <p className={styles.muted}>Extracted {formatDateTime(spec.createdAt)}</p>
            </section>
            <section aria-labelledby="draft-heading" className={styles.draft}>
              <h3 id="draft-heading" className={styles.paneTitle}>
                Extracted draft {readOnly ? "" : "(editable)"}
              </h3>
              <DraftEditor
                draft={draft}
                onChange={change}
                readOnly={readOnly}
                approvedRefs={approvedRefs}
                canApprove={can.approve}
                onApproveDoor={doApproveDoor}
                approvingRef={approveDoor.isPending ? (approveDoor.variables?.reference ?? null) : null}
              />
            </section>
          </div>
        </div>
      </Card>

      {!approved ? (
        <Card>
          {problems.length > 0 ? (
            <div className={styles.problems} role="note">
              <strong>Before this can be approved:</strong>
              <ul>
                {problems.slice(0, 6).map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </div>
          ) : null}
          <div className={styles.footer}>
            <Button variant="secondary" icon={<Save size={16} aria-hidden />} onClick={save} loading={saveDraft.isPending} disabled={!can.edit || busy || !dirty}>
              Save Draft
            </Button>
            <Button variant="danger" icon={<Undo2 size={16} aria-hidden />} onClick={() => setReturning(true)} disabled={!can.approve || busy}>
              Reject / Return for Changes
            </Button>
            <Button icon={<CheckCircle2 size={16} aria-hidden />} onClick={() => setConfirming(true)} disabled={!can.approve || busy || problems.length > 0}>
              {approvedCount > 0 ? `Approve remaining ${pendingCount} door${pendingCount === 1 ? "" : "s"}` : "Approve Reviewed Schedule"}
            </Button>
          </div>
          {!can.approve ? (
            <p className={styles.muted}>
              Approving and returning require the <strong>Reviewer</strong> role (server-enforced). <Link href="/login">Sign in as the reviewer</Link> to continue.
            </p>
          ) : null}
        </Card>
      ) : null}

      <ConfirmDialog
        open={confirming}
        title="Approve reviewed schedule?"
        confirmLabel="Approve schedule"
        loading={approve.isPending}
        onCancel={() => setConfirming(false)}
        onConfirm={doApprove}
        message={
          <>
            <p>
              You confirm that you reviewed {approvedCount > 0 ? `the remaining ${pendingCount}` : `all ${draft.doors.length}`} door line(s) against the source text. This creates or updates those doors in the schedule. Hardware is created as <strong>unverified</strong>.
            </p>
            <p className={styles.confirmNote}>Technical approval required; AI suggestions are not compliance certification.</p>
          </>
        }
      />

      <Modal
        open={returning}
        onClose={() => setReturning(false)}
        title="Return for changes"
        description="Explain what needs to be corrected. The draft stays unapproved."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setReturning(false)} disabled={returnSpec.isPending}>
              Cancel
            </Button>
            <Button variant="danger" onClick={doReturn} loading={returnSpec.isPending} disabled={note.trim().length < 3}>
              Return draft
            </Button>
          </>
        }
      >
        <Textarea label="Reason" value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} required rows={4} />
      </Modal>
    </>
  );
}
