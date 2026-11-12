import { Suspense } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { RequireAuth } from "@/components/layout/RequireAuth";
import { PageSkeleton } from "@/components/skeletons/PageSkeletons";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <AppShell>
      {/* Reads the session cookie at request time, so it streams behind a boundary. */}
      <Suspense fallback={null}>
        <RequireAuth />
      </Suspense>
      <Suspense fallback={<PageSkeleton />}>{children}</Suspense>
    </AppShell>
  );
}
