import { ShieldAlert } from "lucide-react";
import { INDICATIVE_NOTE, TECHNICAL_DISCLAIMER } from "@/lib/domain";
import styles from "./TechnicalNotice.module.css";

/** Shown near technical outputs (extraction, hardware, ratings, costs). */
export function TechnicalNotice({ indicative = false }: { indicative?: boolean }) {
  return (
    <p className={styles.notice}>
      <ShieldAlert size={16} aria-hidden />
      <span>
        <strong>{TECHNICAL_DISCLAIMER}</strong>
        {indicative ? <> {INDICATIVE_NOTE}</> : null}
      </span>
    </p>
  );
}
