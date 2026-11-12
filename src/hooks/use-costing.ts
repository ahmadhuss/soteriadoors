"use client";
import { useMutation, useQuery } from "@tanstack/react-query";
import type { CostingInputDto } from "@/contracts";
import { getCosting, saveCosting } from "@/services/costing.service";
import { queryKeys } from "./query-keys";
import { useInvalidateProject } from "./use-projects";

export function useCosting(projectId: string) {
  return useQuery({
    queryKey: queryKeys.costing(projectId),
    queryFn: ({ signal }) => getCosting(projectId, signal),
    // The editor owns local state while open; don't clobber unsaved edits on window refocus.
    refetchOnWindowFocus: false,
  });
}

export function useSaveCosting(projectId: string) {
  const invalidate = useInvalidateProject();
  return useMutation({
    mutationFn: (input: CostingInputDto) => saveCosting(projectId, input),
    onSuccess: () => invalidate(projectId, queryKeys.costing(projectId), queryKeys.quotationPreview(projectId)),
  });
}
