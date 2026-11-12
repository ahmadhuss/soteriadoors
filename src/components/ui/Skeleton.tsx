import styles from "./Skeleton.module.css";

/** A single shimmering placeholder block. Always decorative — wrap groups in a labelled status region. */
export function Skeleton({
  height = "1rem",
  width = "100%",
  radius,
  className,
}: {
  height?: string;
  width?: string;
  radius?: string;
  className?: string;
}) {
  return <span className={[styles.skeleton, className].filter(Boolean).join(" ")} style={{ height, width, borderRadius: radius }} aria-hidden />;
}

/** Paragraph-like stack of lines; the last one is shorter. */
export function SkeletonLines({ lines = 3, lastWidth = "62%", gap = "0.55rem" }: { lines?: number; lastWidth?: string; gap?: string }) {
  return (
    <span className={styles.lines} style={{ gap }} aria-hidden>
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton key={i} height="0.85rem" width={i === lines - 1 && lines > 1 ? lastWidth : "100%"} />
      ))}
    </span>
  );
}
