/** AI provider and Odoo state. The API never returns keys, URLs or credentials. */
import axios from "axios";
import type { ApiEnvelope, IntegrationsDto, OdooProductDto, OdooSettingsDto, OdooTestResultDto, ProductMappingDto, ProductMappingInputDto } from "@/contracts";
import { credentialsConfig, endpoint, jsonConfig, normalizeApiError, unwrapResponse } from "./api-response";

export async function getIntegrations(signal?: AbortSignal) {
  try {
    return unwrapResponse(
      await axios.get<ApiEnvelope<IntegrationsDto>>(endpoint("/integrations"), { ...credentialsConfig, signal }),
    );
  } catch (error) {
    throw normalizeApiError(error, "Could not load integrations.");
  }
}

/** Admin-only. Runs the connection check with server-side credentials and returns a sanitised message. */
export async function testOdooConnection() {
  try {
    return unwrapResponse(
      await axios.post<ApiEnvelope<OdooTestResultDto>>(endpoint("/odoo/test-connection"), {}, jsonConfig),
    );
  } catch (error) {
    throw normalizeApiError(error, "Could not run the Odoo connection test.");
  }
}

/** Admin-only. Searches sellable products in the connected Odoo. */
export async function searchOdooProducts(query: string, signal?: AbortSignal) {
  try {
    return unwrapResponse(
      await axios.get<ApiEnvelope<OdooProductDto[]>>(endpoint("/odoo/products"), { ...credentialsConfig, params: { q: query }, signal }),
    );
  } catch (error) {
    throw normalizeApiError(error, "Could not load products from Odoo.");
  }
}

/** The Odoo product chosen for each door category. */
export async function getProductMapping(signal?: AbortSignal) {
  try {
    return unwrapResponse(
      await axios.get<ApiEnvelope<ProductMappingDto[]>>(endpoint("/odoo/product-mapping"), { ...credentialsConfig, signal }),
    );
  } catch (error) {
    throw normalizeApiError(error, "Could not load the product mapping.");
  }
}

export async function saveProductMapping(input: ProductMappingInputDto) {
  try {
    return unwrapResponse(
      await axios.put<ApiEnvelope<ProductMappingDto[]>>(endpoint("/odoo/product-mapping"), input, jsonConfig),
    );
  } catch (error) {
    throw normalizeApiError(error, "Could not save the product mapping.");
  }
}

export async function getOdooSettings(signal?: AbortSignal) {
  try {
    return unwrapResponse(await axios.get<ApiEnvelope<OdooSettingsDto>>(endpoint("/odoo/settings"), { ...credentialsConfig, signal }));
  } catch (error) {
    throw normalizeApiError(error, "Could not load the Odoo settings.");
  }
}

export async function saveOdooSettings(input: OdooSettingsDto) {
  try {
    return unwrapResponse(await axios.put<ApiEnvelope<OdooSettingsDto>>(endpoint("/odoo/settings"), input, jsonConfig));
  } catch (error) {
    throw normalizeApiError(error, "Could not save the Odoo settings.");
  }
}
