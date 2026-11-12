"use client";

import Link from "next/link";
import { CalendarClock, ClipboardCheck, FileText, FolderKanban, FolderOpen } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { InlineAlert } from "@/components/ui/InlineAlert";
import { DashboardSkeleton } from "@/components/skeletons/PageSkeletons";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusChip } from "@/components/ui/StatusChip";
import { useDashboard } from "@/hooks/use-projects";
import { formatDate, formatDateTime, PROJECT_STATUS_LABEL, PROJECT_STATUS_TONE } from "@/lib/domain";
import { errorText } from "@/services/api-response";
import styles from "./DashboardView.module.css";

export function DashboardView() {
  const { data, isPending, error } = useDashboard();

  if (isPending) return <DashboardSkeleton />;
  if (error || !data) return <InlineAlert tone="danger" title="Could not load the dashboard">{errorText(error)}</InlineAlert>;

  const { counts } = data;
  const stats = [
    { label: "Total projects", value: counts.totalProjects, icon: FolderKanban, href: "/projects" },
    { label: "Active projects", value: counts.activeProjects, icon: FolderOpen, href: "/projects" },
    { label: "Pending reviews", value: counts.pendingReviews, icon: ClipboardCheck, hint: "Spec drafts + drawings under review" },
    { label: "Draft quotations", value: counts.draftQuotations, icon: FileText },
  ];
  const maxCount = Math.max(1, ...data.statusBreakdown.map((s) => s.count));

  return (
    <>
      <PageHeader title="Dashboard" description="An overview of projects, reviews and quotations across Atome." />

      <div className={styles.stats}>
        {stats.map(({ label, value, icon: Icon, href, hint }) => {
          const body = (
            <>
              <span className={styles.statIcon}>
                <Icon size={20} aria-hidden />
              </span>
              <span className={styles.statValue}>{value}</span>
              <span className={styles.statLabel}>{label}</span>
              {hint ? <span className={styles.statHint}>{hint}</span> : null}
            </>
          );
          return href ? (
            <Link key={label} href={href} className={`${styles.stat} ${styles.statLink}`}>
              {body}
            </Link>
          ) : (
            <div key={label} className={styles.stat}>
              {body}
            </div>
          );
        })}
      </div>

      <div className={styles.grid}>
        <Card title="Projects" description="Jump straight into a project">
          {data.projects.length === 0 ? (
            <EmptyState title="No projects yet" description="Create your first project from the Projects page." />
          ) : (
            <ul className={styles.list}>
              {data.projects.map((p) => (
                <li key={p.id}>
                  <Link href={`/projects/${p.id}`} className={styles.projectLink}>
                    <span>
                      <strong>{p.reference}</strong> · {p.name}
                      <span className={styles.sub}>
                        {p.customer} · {p.doorLines} door line(s)
                      </span>
                    </span>
                    <StatusChip tone={PROJECT_STATUS_TONE[p.status]}>{PROJECT_STATUS_LABEL[p.status]}</StatusChip>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Project status breakdown">
          <ul className={styles.bars}>
            {data.statusBreakdown.map((s) => (
              <li key={s.status} className={styles.barRow}>
                <span className={styles.barLabel}>{PROJECT_STATUS_LABEL[s.status]}</span>
                <span className={styles.barTrack} aria-hidden>
                  <span className={styles.barFill} style={{ width: `${(s.count / maxCount) * 100}%` }} />
                </span>
                <span className={styles.barCount}>{s.count}</span>
              </li>
            ))}
          </ul>
        </Card>

        <Card title="Upcoming target dates" actions={<CalendarClock size={18} aria-hidden />}>
          {data.upcoming.length === 0 ? (
            <p className={styles.muted}>No upcoming target dates.</p>
          ) : (
            <ul className={styles.list}>
              {data.upcoming.map((u) => (
                <li key={u.id}>
                  <Link href={`/projects/${u.id}`} className={styles.projectLink}>
                    <span>
                      <strong>{u.reference}</strong> · {u.name}
                    </span>
                    <span className={styles.date}>{formatDate(u.targetDate)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Recent activity">
          {data.recentActivity.length === 0 ? (
            <p className={styles.muted}>No activity recorded yet.</p>
          ) : (
            <ul className={styles.activity}>
              {data.recentActivity.map((a) => (
                <li key={a.id}>
                  <p className={styles.activitySummary}>{a.summary}</p>
                  <p className={styles.sub}>
                    {a.projectReference ? (
                      <Link href={`/projects/${a.projectId}`}>{a.projectReference}</Link>
                    ) : (
                      "System"
                    )}
                    {a.actorName ? ` · ${a.actorName}` : ""} · {formatDateTime(a.createdAt)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
