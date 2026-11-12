import type { ReactNode } from "react";
import styles from "./Table.module.css";

/** Responsive table wrapper: horizontal scroll on small screens, consistent header/row styling. */
export function Table({ children, caption, dense }: { children: ReactNode; caption?: string; dense?: boolean }) {
  return (
    <div className={styles.scroll} tabIndex={0} role="region" aria-label={caption}>
      <table className={`${styles.table} ${dense ? styles.dense : ""}`}>
        {caption ? <caption className={styles.caption}>{caption}</caption> : null}
        {children}
      </table>
    </div>
  );
}
