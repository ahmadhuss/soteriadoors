import styles from "./Logo.module.css";

/** Atome mark: a nucleus with two orbits inside a rounded square (same artwork as src/app/icon.svg). */
export function LogoMark({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden className={styles.mark}>
      <rect width="32" height="32" rx="8" fill="currentColor" />
      <ellipse cx="16" cy="16" rx="10.5" ry="4.4" transform="rotate(-38 16 16)" stroke="#fff" strokeWidth="1.9" />
      <ellipse cx="16" cy="16" rx="10.5" ry="4.4" transform="rotate(38 16 16)" stroke="#fff" strokeWidth="1.9" />
      <circle cx="16" cy="16" r="2.9" fill="#fff" />
    </svg>
  );
}

export function Logo({ light = false }: { light?: boolean }) {
  return (
    <span className={`${styles.logo} ${light ? styles.light : ""}`}>
      <LogoMark />
      <span className={styles.word}>
        <span className={styles.name}>Atome</span>
        <span className={styles.tag}>Manufacturing</span>
      </span>
    </span>
  );
}
