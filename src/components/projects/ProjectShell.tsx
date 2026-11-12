"use client";

import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { InlineAlert } from "@/components/ui/InlineAlert";
import { Skeleton } from "@/components/ui/Skeleton";
import { StatusChip } from "@/components/ui/StatusChip";
import { useProject } from "@/hooks/use-projects";
import { PROJECT_STATUS_LABEL, PROJECT_STATUS_TONE } from "@/lib/domain";
import { ApiError } from "@/services/api-response";
import styles from "./ProjectShell.module.css";

const TABS = [
  { slug: "", label: "Overview" },
  { slug: "/specifications", label: "Specifications" },
  { slug: "/doors", label: "Doors & hardware" },
  { slug: "/drawings", label: "Drawings" },
  { slug: "/costing", label: "Costing" },
  { slug: "/quotation", label: "Quotation" },
];

/** Project header + section tabs shared by every /projects/[id]/* page. */
export function ProjectShell({ children }: { children: ReactNode }) {
  const { id } = useParams<{ id: string }>();
  const pathname = usePathname();
  const { data: project, error, isPending } = useProject(id);
  const base = `/projects/${id}`;

  if (error) {
    const notFound = error instanceof ApiError && error.status === 404;
    return (
      <InlineAlert tone="danger" title={notFound ? "Project not found" : "Could not load this project"} action={<Link href="/projects">Back to projects</Link>}>
        {notFound ? "It may have been removed." : error.message}
      </InlineAlert>
    );
  }

  return (
    <div className={styles.shell}>
      <nav aria-label="Breadcrumb" className={styles.crumbs}>
        <Link href="/projects">Projects</Link>
        <ChevronRight size={14} aria-hidden />
        <span>{project?.reference ?? "…"}</span>
      </nav>

      <div className={styles.head}>
        {isPending || !project ? (
          <Skeleton height="2rem" width="22rem" />
        ) : (
          <>
            <div>
              <h1 className={styles.title}>
                {project.reference} · {project.name}
              </h1>
              <p className={styles.meta}>
                {project.customer}
                {project.location ? ` · ${project.location}` : ""}
              </p>
            </div>
            <StatusChip tone={PROJECT_STATUS_TONE[project.status]}>{PROJECT_STATUS_LABEL[project.status]}</StatusChip>
          </>
        )}
      </div>

      <nav aria-label="Project sections" className={styles.tabs}>
        {TABS.map((t) => {
          const href = `${base}${t.slug}`;
          const active = t.slug === "" ? pathname === base : pathname.startsWith(href);
          return (
            <Link key={t.slug} href={href} className={`${styles.tab} ${active ? styles.active : ""}`} aria-current={active ? "page" : undefined}>
              {t.label}
            </Link>
          );
        })}
      </nav>

      <div className={styles.body}>{children}</div>
    </div>
  );
}
