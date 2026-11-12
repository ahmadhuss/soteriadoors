"use client";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  actOnRevision,
  getDrawings,
  uploadRevision,
  type RevisionAction,
  type UploadRevisionInput,
} from "@/services/drawings.service";
import { queryKeys } from "./query-keys";
import { useInvalidateProject } from "./use-projects";

export function useDrawings(projectId: string) {
  return useQuery({ queryKey: queryKeys.drawings(projectId), queryFn: ({ signal }) => getDrawings(projectId, signal) });
}

export function useUploadRevision(projectId: string) {
  const invalidate = useInvalidateProject();
  return useMutation({
    mutationFn: (v: { input: Omit<UploadRevisionInput, "projectId">; onProgress?: (p: number) => void }) =>
      uploadRevision({ ...v.input, projectId }, v.onProgress),
    onSuccess: () => invalidate(projectId, queryKeys.drawings(projectId)),
  });
}

export function useRevisionAction(projectId: string) {
  const invalidate = useInvalidateProject();
  return useMutation({
    mutationFn: (v: { revisionId: string; action: RevisionAction }) => actOnRevision(v.revisionId, v.action),
    // Always refetch — even on failure the server state may differ from what the user saw.
    onSettled: () => invalidate(projectId, queryKeys.drawings(projectId)),
  });
}
