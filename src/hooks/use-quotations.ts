"use client";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  createDraftQuotation,
  getQuotationPreview,
  getQuotations,
  reconcileQuotation,
} from "@/services/quotations.service";
import { queryKeys } from "./query-keys";
import { useInvalidateProject } from "./use-projects";

export function useQuotationPreview(projectId: string) {
  return useQuery({
    queryKey: queryKeys.quotationPreview(projectId),
    queryFn: ({ signal }) => getQuotationPreview(projectId, signal),
  });
}

export function useQuotations(projectId: string) {
  return useQuery({ queryKey: queryKeys.quotations(projectId), queryFn: ({ signal }) => getQuotations(projectId, signal) });
}

/** The button using this must be disabled while `isPending` (the API is also idempotent). */
export function useCreateDraftQuotation(projectId: string) {
  const invalidate = useInvalidateProject();
  return useMutation({
    mutationFn: () => createDraftQuotation(projectId),
    onSettled: () => invalidate(projectId, queryKeys.quotations(projectId), queryKeys.quotationPreview(projectId)),
  });
}

export function useReconcileQuotation(projectId: string) {
  const invalidate = useInvalidateProject();
  return useMutation({
    mutationFn: (quotationId: string) => reconcileQuotation(quotationId),
    onSettled: () => invalidate(projectId, queryKeys.quotations(projectId)),
  });
}
