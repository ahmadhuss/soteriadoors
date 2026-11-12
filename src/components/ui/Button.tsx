"use client";

import Link, { useLinkStatus } from "next/link";
import { useRef, useState, type ComponentProps, type MouseEvent, type ReactNode } from "react";
import { Spinner } from "./Spinner";
import styles from "./Button.module.css";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "sm" | "md";

interface CommonProps {
  variant?: Variant;
  size?: Size;
  /** Disables the button and shows the spinner in place of its label. */
  loading?: boolean;
  icon?: ReactNode;
  children?: ReactNode;
  className?: string;
}

type ButtonProps = CommonProps &
  Omit<ComponentProps<"button">, keyof CommonProps | "onClick"> & {
    href?: undefined;
    /** May return a promise: the button then stays disabled with the spinner until it settles. */
    onClick?: (event: MouseEvent<HTMLButtonElement>) => unknown;
  };
type LinkProps = CommonProps & Omit<ComponentProps<typeof Link>, keyof CommonProps> & { href: string };

const MIN_PENDING_MS = 300;

function Inner({ icon, children, loading }: { icon?: ReactNode; children?: ReactNode; loading: boolean }) {
  return (
    <>
      <span className={styles.content}>
        {icon}
        {children}
      </span>
      {loading ? (
        <span className={styles.spinnerWrap} role="status" aria-label="Loading">
          <Spinner size={16} />
        </span>
      ) : null}
    </>
  );
}

/** Rendered inside <Link>: shows the spinner (and locks the button) from click until the next page is ready. */
function LinkInner({ icon, children }: { icon?: ReactNode; children?: ReactNode }) {
  const { pending } = useLinkStatus();
  return (
    <span className={styles.linkInner} data-pending={pending ? "true" : undefined}>
      <Inner icon={icon} loading={pending}>
        {children}
      </Inner>
    </span>
  );
}

/**
 * Every button in the app: disabled while busy, label hidden, spinner centred over it (no width jump).
 * - `loading` for state owned by the caller (e.g. a mutation's isPending).
 * - an async `onClick` is tracked automatically, with a ref lock against double clicks.
 * - a `href` renders a Link that is locked with the spinner while the navigation is in flight.
 */
export function Button(props: ButtonProps | LinkProps) {
  const { variant = "primary", size = "md", loading = false, icon, children, className, ...rest } = props;
  const [actionPending, setActionPending] = useState(false);
  const locked = useRef(false);
  const cls = [styles.button, styles[variant], styles[size], className].filter(Boolean).join(" ");

  if ("href" in rest && rest.href !== undefined) {
    return (
      <Link {...(rest as Omit<LinkProps, keyof CommonProps>)} className={cls}>
        <LinkInner icon={icon}>{children}</LinkInner>
      </Link>
    );
  }

  const { type = "button", disabled, onClick, ...buttonRest } = rest as Omit<ButtonProps, keyof CommonProps>;
  const busy = loading || actionPending;

  async function handleClick(event: MouseEvent<HTMLButtonElement>) {
    if (locked.current || !onClick) return;
    const result = onClick(event);
    if (!(result instanceof Promise)) return;
    locked.current = true;
    setActionPending(true);
    const startedAt = Date.now();
    try {
      await result;
    } catch {
      // The caller handles its own errors; the button only needs to unlock.
    } finally {
      const remaining = Math.max(0, MIN_PENDING_MS - (Date.now() - startedAt));
      if (remaining > 0) await new Promise((resolve) => setTimeout(resolve, remaining));
      locked.current = false;
      setActionPending(false);
    }
  }

  return (
    <button {...buttonRest} type={type} className={cls} disabled={disabled || busy} aria-busy={busy || undefined} onClick={onClick ? handleClick : undefined}>
      <Inner icon={icon} loading={busy}>
        {children}
      </Inner>
    </button>
  );
}
