"use client";
import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/**
 * `false` on the server and during the hydration render, `true` afterwards.
 * Use it to keep client-only state (e.g. a cached session) from changing what React hydrates —
 * React never patches mismatched attributes such as `disabled`.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(subscribe, () => true, () => false);
}
