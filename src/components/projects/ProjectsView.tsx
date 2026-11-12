"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FolderPlus, Search } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input, Select } from "@/components/ui/Field";
import { InlineAlert } from "@/components/ui/InlineAlert";
import { TableSkeleton } from "@/components/skeletons/PageSkeletons";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusChip } from "@/components/ui/StatusChip";
import { Table } from "@/components/ui/Table";
import type { ProjectStatus } from "@/contracts";
import { useDebounced } from "@/hooks/use-debounced";
import { useProjects } from "@/hooks/use-projects";
import { useSession } from "@/hooks/use-session";
import { formatDate, PROJECT_STATUS_LABEL, PROJECT_STATUS_ORDER, PROJECT_STATUS_TONE } from "@/lib/domain";
import { errorText } from "@/services/api-response";
import { ProjectFormModal } from "./ProjectFormModal";
import styles from "./ProjectsView.module.css";

export function ProjectsView() {
  const router = useRouter();
  const { can } = useSession();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<ProjectStatus | "">("");
  const [creating, setCreating] = useState(false);
  const q = useDebounced(search.trim());
  const { data, isPending, isFetching, error } = useProjects({ q, status });

  return (
    <>
      <PageHeader
        title="Projects"
        description="Search, filter and open projects. Each project walks through specification review, door schedule, drawings, costing and a draft quotation."
        actions={
          <Button icon={<FolderPlus size={16} aria-hidden />} onClick={() => setCreating(true)} disabled={!can.edit}>
            New project
          </Button>
        }
      />

      <Card flush>
        <div className={styles.filters}>
          <Input
            label="Search"
            type="search"
            placeholder="Reference, name, customer or location"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            wrapperClassName={styles.search}
          />
          <Select
            label="Status"
            value={status}
            onChange={(e) => setStatus(e.target.value as ProjectStatus | "")}
            placeholder="All statuses"
            options={PROJECT_STATUS_ORDER.map((s) => ({ value: s, label: PROJECT_STATUS_LABEL[s] }))}
            wrapperClassName={styles.statusFilter}
          />
          {isFetching && !isPending ? <span className={styles.updating}>Updating…</span> : null}
        </div>

        {isPending ? (
          <TableSkeleton columns={7} rows={6} />
        ) : error || !data ? (
          <div className={styles.pad}>
            <InlineAlert tone="danger" title="Could not load projects">
              {errorText(error)}
            </InlineAlert>
          </div>
        ) : data.items.length === 0 ? (
          <EmptyState
            icon={<Search size={22} aria-hidden />}
            title={q || status ? "No projects match your filters" : "No projects yet"}
            description={q || status ? "Try a different search term or clear the status filter." : "Create a project to start the workflow."}
            action={
              q || status ? (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setSearch("");
                    setStatus("");
                  }}
                >
                  Clear filters
                </Button>
              ) : can.edit ? (
                <Button onClick={() => setCreating(true)}>New project</Button>
              ) : undefined
            }
          />
        ) : (
          <Table caption="Projects">
            <thead>
              <tr>
                <th>Reference</th>
                <th>Name</th>
                <th>Customer</th>
                <th>Location</th>
                <th>Status</th>
                <th>Target date</th>
                <th className="num">Door lines</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((p) => (
                <tr key={p.id}>
                  <td>
                    <Link href={`/projects/${p.id}`}>
                      <strong>{p.reference}</strong>
                    </Link>
                  </td>
                  <td>{p.name}</td>
                  <td>{p.customer}</td>
                  <td>{p.location ?? "—"}</td>
                  <td>
                    <StatusChip tone={PROJECT_STATUS_TONE[p.status]}>{PROJECT_STATUS_LABEL[p.status]}</StatusChip>
                  </td>
                  <td>{formatDate(p.targetDate)}</td>
                  <td className="num">{p.doorLines}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
        {data?.pagination.hasMore ? <p className={styles.more}>Showing the first {data.items.length} projects — refine your search to see others.</p> : null}
      </Card>

      <ProjectFormModal open={creating} onClose={() => setCreating(false)} onSaved={(id) => router.push(`/projects/${id}`)} />
    </>
  );
}
