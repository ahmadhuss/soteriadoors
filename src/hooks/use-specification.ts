"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ExtractedDraft, ExtractionMethod } from "@/contracts";
import {
  approveSpecification,
  approveSpecificationDoor,
  extractRequirements,
  getExtractionMethods,
  getLatestSpecification,
  returnSpecification,
  saveSpecificationDraft,
} from "@/services/specifications.service";
import { queryKeys } from "./query-keys";
import { useInvalidateProject } from "./use-projects";

export function useLatestSpecification(projectId: string) {
  return useQuery({
    queryKey: queryKeys.specification(projectId),
    queryFn: ({ signal }) => getLatestSpecification(projectId, signal),
  });
}

export function useExtractionMethods() {
  return useQuery({ queryKey: queryKeys.extractionMethods, queryFn: ({ signal }) => getExtractionMethods(signal), staleTime: 60_000 });
}

export function useExtractRequirements(projectId: string) {
  const invalidate = useInvalidateProject();
  return useMutation({
    mutationFn: (v: { sourceText: string; method: ExtractionMethod }) => extractRequirements({ projectId, ...v }),
    onSuccess: () => invalidate(projectId, queryKeys.specification(projectId)),
  });
}

export function useSaveDraft(projectId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; draft: ExtractedDraft }) => saveSpecificationDraft(v.id, v.draft),
    onSuccess: () => client.invalidateQueries({ queryKey: queryKeys.specification(projectId) }),
  });
}

/** Explicit human approval (Reviewer). Creates/updates the door schedule from the reviewed draft. */
export function useApproveSchedule(projectId: string) {
  const invalidate = useInvalidateProject();
  return useMutation({
    mutationFn: (v: { id: string; draft: ExtractedDraft }) => approveSpecification(v.id, v.draft),
    onSuccess: () => invalidate(projectId, queryKeys.specification(projectId), queryKeys.doors(projectId)),
  });
}

/** Approves a single door of the draft (Reviewer). */
export function useApproveSpecDoor(projectId: string) {
  const invalidate = useInvalidateProject();
  return useMutation({
    mutationFn: (v: { id: string; reference: string; draft: ExtractedDraft }) => approveSpecificationDoor(v.id, v.reference, v.draft),
    onSuccess: () => invalidate(projectId, queryKeys.specification(projectId), queryKeys.doors(projectId)),
  });
}

export function useReturnSpecification(projectId: string) {
  const invalidate = useInvalidateProject();
  return useMutation({
    mutationFn: (v: { id: string; note: string }) => returnSpecification(v.id, v.note),
    onSuccess: () => invalidate(projectId, queryKeys.specification(projectId)),
  });
}
