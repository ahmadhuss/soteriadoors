"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { OdooSettingsDto, ProductMappingInputDto } from "@/contracts";
import { getIntegrations, getOdooSettings, getProductMapping, saveOdooSettings, saveProductMapping, searchOdooProducts, testOdooConnection } from "@/services/integrations.service";
import { queryKeys } from "./query-keys";

export function useIntegrations() {
  return useQuery({ queryKey: queryKeys.integrations, queryFn: ({ signal }) => getIntegrations(signal) });
}

export function useTestOdooConnection() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: testOdooConnection,
    onSettled: () => client.invalidateQueries({ queryKey: queryKeys.integrations }),
  });
}

/** The Odoo product chosen for each door category. */
export function useProductMapping() {
  return useQuery({ queryKey: queryKeys.productMapping, queryFn: ({ signal }) => getProductMapping(signal) });
}

export function useSaveProductMapping() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: ProductMappingInputDto) => saveProductMapping(input),
    onSuccess: (data) => {
      client.setQueryData(queryKeys.productMapping, data);
      // Quotation previews depend on the mapping.
      return client.invalidateQueries({ queryKey: ["quotation-preview"] });
    },
  });
}

/** Search the connected Odoo's sellable products (Admin). Only runs while the picker is open. */
export function useOdooProductSearch(query: string, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.odooProducts(query),
    queryFn: ({ signal }) => searchOdooProducts(query, signal),
    enabled,
    staleTime: 30_000,
  });
}

export function useOdooSettings() {
  return useQuery({ queryKey: queryKeys.odooSettings, queryFn: ({ signal }) => getOdooSettings(signal) });
}

export function useSaveOdooSettings() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: OdooSettingsDto) => saveOdooSettings(input),
    onSuccess: (data) => client.setQueryData(queryKeys.odooSettings, data),
  });
}
