import type { ReactNode } from "react";
import type { Tone } from "@/lib/domain";
import styles from "./StatusChip.module.css";

export function StatusChip({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className={`${styles.chip} ${styles[tone]}`}>
      <span className={styles.dot} aria-hidden />
      {children}
    </span>
  );
}
