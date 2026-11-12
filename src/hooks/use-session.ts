"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { canApprove, canConfigure, canEdit } from "@/lib/auth/permissions";
import { getSession, login, logout } from "@/services/auth.service";
import { useHydrated } from "./use-hydrated";
import { queryKeys } from "./query-keys";

export function useSession() {
  const query = useQuery({ queryKey: queryKeys.session, queryFn: ({ signal }) => getSession(signal), staleTime: 60_000 });
  // Until hydration finishes, behave exactly like the server render (no session) to avoid mismatches.
  const hydrated = useHydrated();
  const user = hydrated ? (query.data ?? null) : null;
  const role = user?.role;
  return {
    ...query,
    user,
    // UI hints only — every API call re-checks permissions server-side.
    can: {
      edit: role ? canEdit(role) : false,
      approve: role ? canApprove(role) : false,
      configure: role ? canConfigure(role) : false,
    },
  };
}

export function useLogin() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: login,
    onSuccess: (user) => client.setQueryData(queryKeys.session, user),
  });
}

export function useLogout() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: logout,
    onSuccess: () => client.clear(),
  });
}
