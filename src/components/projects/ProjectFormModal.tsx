"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Input, Select, Textarea } from "@/components/ui/Field";
import { InlineAlert } from "@/components/ui/InlineAlert";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import type { ProjectDetailDto, ProjectInputDto } from "@/contracts";
import { useCreateProject, useUpdateProject } from "@/hooks/use-projects";
import { PROJECT_STATUS_LABEL, PROJECT_STATUS_ORDER } from "@/lib/domain";
import { ApiError } from "@/services/api-response";
import styles from "./ProjectFormModal.module.css";

const toDateInput = (iso: string | null | undefined) => (iso ? iso.slice(0, 10) : "");

function initial(project?: ProjectDetailDto): ProjectInputDto {
  return {
    reference: project?.reference ?? "",
    name: project?.name ?? "",
    customerName: project?.customer ?? "",
    location: project?.location ?? "",
    description: project?.description ?? "",
    startDate: toDateInput(project?.startDate),
    targetDate: toDateInput(project?.targetDate),
    status: project?.status ?? "DRAFT",
  };
}

interface Props {
  open: boolean;
  onClose: () => void;
  /** Omit to create a project. */
  project?: ProjectDetailDto;
  onSaved?: (id: string) => void;
}

export function ProjectFormModal({ open, onClose, project, onSaved }: Props) {
  // Remount the form body each time the modal opens so values reset.
  return (
    <Modal open={open} onClose={onClose} title={project ? `Edit ${project.reference}` : "New project"} description="Create the project record. Specifications, doors and drawings are added next." size="md">
      <ProjectForm key={project?.id ?? "new"} project={project} onClose={onClose} onSaved={onSaved} />
    </Modal>
  );
}

function ProjectForm({ project, onClose, onSaved }: Omit<Props, "open">) {
  const toast = useToast();
  const create = useCreateProject();
  const update = useUpdateProject(project?.id ?? "");
  const [values, setValues] = useState<ProjectInputDto>(() => initial(project));
  const mutation = project ? update : create;
  const error = mutation.error instanceof ApiError ? mutation.error : null;
  const fields = error?.fields ?? {};

  const set = <K extends keyof ProjectInputDto>(key: K) => (e: { target: { value: string } }) =>
    setValues((v) => ({ ...v, [key]: e.target.value as ProjectInputDto[K] }));

  function submit(e: FormEvent) {
    e.preventDefault();
    mutation.mutate(values, {
      onSuccess: (saved) => {
        toast.success(project ? "Project updated." : `Project ${values.reference} created.`);
        onSaved?.(saved.id);
        onClose();
      },
    });
  }

  return (
    <form onSubmit={submit} className={styles.form} noValidate>
      {error && Object.keys(fields).length === 0 ? <InlineAlert tone="danger">{error.message}</InlineAlert> : null}
      <div className={styles.row}>
        <Input label="Reference" value={values.reference} onChange={set("reference")} error={fields.reference?.[0]} required maxLength={40} hint="Unique, e.g. PRJ-1003" />
        <Select
          label="Status"
          value={values.status}
          onChange={set("status")}
          options={PROJECT_STATUS_ORDER.map((s) => ({ value: s, label: PROJECT_STATUS_LABEL[s] }))}
          error={fields.status?.[0]}
        />
      </div>
      <Input label="Project name" value={values.name} onChange={set("name")} error={fields.name?.[0]} required maxLength={120} />
      <Input label="Customer" value={values.customerName} onChange={set("customerName")} error={fields.customerName?.[0]} required maxLength={120} hint="A new customer is created automatically if the name is not yet known." />
      <Input label="Location" value={values.location} onChange={set("location")} error={fields.location?.[0]} maxLength={160} />
      <div className={styles.row}>
        <Input label="Start date" type="date" value={values.startDate} onChange={set("startDate")} error={fields.startDate?.[0]} />
        <Input label="Target date" type="date" value={values.targetDate} onChange={set("targetDate")} error={fields.targetDate?.[0]} />
      </div>
      <Textarea label="Description" value={values.description} onChange={set("description")} error={fields.description?.[0]} maxLength={2000} />
      <div className={styles.actions}>
        <Button variant="secondary" onClick={onClose} disabled={mutation.isPending}>
          Cancel
        </Button>
        <Button type="submit" loading={mutation.isPending}>
          {project ? "Save changes" : "Create project"}
        </Button>
      </div>
    </form>
  );
}
