import type { ReactNode } from "react";
import { Skeleton, SkeletonLines } from "@/components/ui/Skeleton";
import styles from "./PageSkeletons.module.css";

/**
 * Loading skeletons that mirror the real screens (same cards, tables and grids), so content
 * replaces them without the layout jumping. Spinners are reserved for buttons.
 */

function Region({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="status" aria-busy="true" aria-label={label} className={styles.region}>
      {children}
    </div>
  );
}

function HeaderSkeleton({ action = false }: { action?: boolean }) {
  return (
    <div className={styles.header}>
      <div className={styles.headerText}>
        <Skeleton height="1.9rem" width="13rem" />
        <Skeleton height="0.9rem" width="min(28rem, 90%)" />
      </div>
      {action ? <Skeleton height="2.5rem" width="8.5rem" radius="var(--radius-sm)" /> : null}
    </div>
  );
}

function CardSkeleton({ title = true, flush = false, children }: { title?: boolean; flush?: boolean; children: ReactNode }) {
  return (
    <div className={styles.card}>
      {title ? (
        <div className={styles.cardHead}>
          <Skeleton height="1.15rem" width="11rem" />
          <Skeleton height="0.8rem" width="16rem" />
        </div>
      ) : null}
      <div className={flush ? styles.flush : styles.cardBody}>{children}</div>
    </div>
  );
}

/** Table-shaped placeholder: header row + rows of varied-width cells. */
export function TableSkeleton({ columns = 5, rows = 5 }: { columns?: number; rows?: number }) {
  const widths = ["38%", "62%", "48%", "72%", "54%", "66%", "44%"];
  return (
    <div className={styles.table} role="status" aria-busy="true" aria-label="Loading table">
      <div className={styles.tableRow} style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
        {Array.from({ length: columns }, (_, c) => (
          <Skeleton key={c} height="0.7rem" width="55%" />
        ))}
      </div>
      {Array.from({ length: rows }, (_, r) => (
        <div key={r} className={styles.tableRow} style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
          {Array.from({ length: columns }, (_, c) => (
            <Skeleton key={c} height="0.9rem" width={widths[(r + c * 2) % widths.length]} />
          ))}
        </div>
      ))}
    </div>
  );
}

/** Stacked list rows (activity, quotations). */
export function ListSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className={styles.list} role="status" aria-busy="true" aria-label="Loading list">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className={styles.listRow}>
          <div className={styles.listMain}>
            <Skeleton height="1rem" width={i % 2 ? "46%" : "58%"} />
            <Skeleton height="0.75rem" width="34%" />
          </div>
          <Skeleton height="1.4rem" width="6.5rem" radius="999px" />
        </div>
      ))}
    </div>
  );
}

function StatsSkeleton() {
  return (
    <div className={styles.stats}>
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i} className={styles.stat}>
          <Skeleton height="2.75rem" width="2.75rem" radius="var(--radius-md)" />
          <div className={styles.statText}>
            <Skeleton height="1.6rem" width="3rem" />
            <Skeleton height="0.8rem" width="7rem" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <Region label="Loading dashboard">
      <HeaderSkeleton />
      <StatsSkeleton />
      <div className={styles.twoCol}>
        <CardSkeleton>
          <ListSkeleton rows={4} />
        </CardSkeleton>
        <CardSkeleton>
          <div className={styles.bars}>
            {Array.from({ length: 7 }, (_, i) => (
              <div key={i} className={styles.barRow}>
                <Skeleton height="0.8rem" width="70%" />
                <Skeleton height="0.6rem" width={`${90 - i * 11}%`} radius="999px" />
              </div>
            ))}
          </div>
        </CardSkeleton>
        <CardSkeleton>
          <ListSkeleton rows={3} />
        </CardSkeleton>
        <CardSkeleton>
          <ListSkeleton rows={4} />
        </CardSkeleton>
      </div>
    </Region>
  );
}

export function ProjectOverviewSkeleton() {
  return (
    <Region label="Loading project">
      <div className={styles.overview}>
        <CardSkeleton>
          <div className={styles.steps}>
            {Array.from({ length: 5 }, (_, i) => (
              <div key={i} className={styles.step}>
                <Skeleton height="2rem" width="2rem" radius="50%" />
                <div className={styles.listMain}>
                  <Skeleton height="1rem" width="55%" />
                  <Skeleton height="0.75rem" width="75%" />
                </div>
                <Skeleton height="2rem" width="6.5rem" radius="var(--radius-sm)" />
              </div>
            ))}
          </div>
        </CardSkeleton>
        <CardSkeleton>
          <div className={styles.details}>
            {Array.from({ length: 5 }, (_, i) => (
              <div key={i} className={styles.listMain}>
                <Skeleton height="0.65rem" width="5rem" />
                <Skeleton height="0.95rem" width="80%" />
              </div>
            ))}
          </div>
        </CardSkeleton>
      </div>
    </Region>
  );
}

export function ReviewSkeleton() {
  return (
    <Region label="Loading draft">
      <CardSkeleton>
        <div className={styles.review}>
          <Skeleton height="3.5rem" width="100%" radius="var(--radius-md)" />
          <div className={styles.split}>
            <div className={styles.listMain}>
              <Skeleton height="1rem" width="7rem" />
              <SkeletonLines lines={6} />
            </div>
            <div className={styles.listMain}>
              <Skeleton height="1rem" width="10rem" />
              <div className={styles.formGrid}>
                {Array.from({ length: 6 }, (_, i) => (
                  <div key={i} className={styles.listMain}>
                    <Skeleton height="0.7rem" width="4.5rem" />
                    <Skeleton height="2.5rem" width="100%" />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </CardSkeleton>
    </Region>
  );
}

export function DoorsSkeleton() {
  return (
    <Region label="Loading door schedule">
      <div className={styles.kpis}>
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className={styles.kpi}>
            <Skeleton height="1.5rem" width="3rem" />
            <Skeleton height="0.8rem" width="6rem" />
          </div>
        ))}
      </div>
      <CardSkeleton title={false} flush>
        <TableSkeleton columns={7} rows={4} />
      </CardSkeleton>
      <div className={styles.twoCol}>
        <CardSkeleton>
          <ListSkeleton rows={3} />
        </CardSkeleton>
        <CardSkeleton>
          <ListSkeleton rows={3} />
        </CardSkeleton>
      </div>
    </Region>
  );
}

export function DrawingsSkeleton() {
  return (
    <Region label="Loading drawings">
      <CardSkeleton flush>
        <TableSkeleton columns={6} rows={2} />
      </CardSkeleton>
    </Region>
  );
}

export function CostingSkeleton() {
  return (
    <Region label="Loading costing">
      <CardSkeleton>
        <div className={styles.settings}>
          {Array.from({ length: 2 }, (_, i) => (
            <div key={i} className={styles.listMain}>
              <Skeleton height="0.75rem" width="9rem" />
              <Skeleton height="2.5rem" width="100%" />
            </div>
          ))}
        </div>
      </CardSkeleton>
      <CardSkeleton flush>
        <TableSkeleton columns={5} rows={5} />
      </CardSkeleton>
      <CardSkeleton>
        <div className={styles.totals}>
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className={styles.total}>
              <Skeleton height="0.65rem" width="70%" />
              <Skeleton height="1.4rem" width="60%" />
            </div>
          ))}
        </div>
      </CardSkeleton>
    </Region>
  );
}

export function QuotationReviewSkeleton() {
  return (
    <Region label="Preparing quotation review">
      <CardSkeleton>
        <div className={styles.review}>
          <Skeleton height="3.5rem" width="100%" radius="var(--radius-md)" />
          <TableSkeleton columns={4} rows={3} />
        </div>
      </CardSkeleton>
    </Region>
  );
}

export function IntegrationsSkeleton() {
  return (
    <Region label="Loading integrations">
      <HeaderSkeleton />
      <div className={styles.twoCol}>
        {Array.from({ length: 2 }, (_, i) => (
          <CardSkeleton key={i}>
            <div className={styles.review}>
              <Skeleton height="1.5rem" width="7rem" radius="999px" />
              <Skeleton height="4rem" width="100%" radius="var(--radius-md)" />
              <Skeleton height="2.5rem" width="10rem" radius="var(--radius-sm)" />
            </div>
          </CardSkeleton>
        ))}
      </div>
    </Region>
  );
}

/** Generic fallback while a route segment resolves. */
export function PageSkeleton() {
  return (
    <Region label="Loading page">
      <HeaderSkeleton action />
      <CardSkeleton>
        <SkeletonLines lines={4} />
      </CardSkeleton>
      <CardSkeleton flush>
        <TableSkeleton columns={5} rows={4} />
      </CardSkeleton>
    </Region>
  );
}
