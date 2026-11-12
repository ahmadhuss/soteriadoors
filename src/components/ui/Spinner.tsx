import type { CSSProperties } from "react";
import styles from "./Spinner.module.css";

/** Eight-petal spinner (same look as the MFO buttons). Inherits the current text colour. */
export function Spinner({ size = 18, className }: { size?: number; className?: string }) {
  return (
    <span className={[styles.spinner, className].filter(Boolean).join(" ")} style={{ width: size, height: size }} aria-hidden>
      {Array.from({ length: 8 }, (_, i) => (
        <span key={i} className={styles.leaf} style={{ "--i": i } as CSSProperties} />
      ))}
    </span>
  );
}
