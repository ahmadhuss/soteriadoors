/**
 * Draft quotations. Without an Odoo connection a local QT-… record is saved and stays "Not synced"; live mode
 * creates a draft sale.order in Odoo (never confirmed). Submissions are idempotent.
 */
import axios from "axios";
import type { ApiEnvelope, CreateQuotationResultDto, QuotationDto, QuotationPreviewDto } from "@/contracts";
import { credentialsConfig, endpoint, jsonConfig, normalizeApiError, unwrapResponse } from "./api-response";

export async function getQuotationPreview(projectId: string, signal?: AbortSignal) {
  try {
    return unwrapResponse(
      await axios.get<ApiEnvelope<QuotationPreviewDto>>(endpoint(`/projects/${projectId}/quotation-preview`), {
        ...credentialsConfig,
        signal,
      }),
    );
  } catch (error) {
    throw normalizeApiError(error, "Could not load the quotation review.");
  }
}

export async function getQuotations(projectId: string, signal?: AbortSignal) {
  try {
    return unwrapResponse(
      await axios.get<ApiEnvelope<QuotationDto[]>>(endpoint("/odoo/quotations"), {
        ...credentialsConfig,
        params: { projectId },
        signal,
      }),
    );
  } catch (error) {
    throw normalizeApiError(error, "Could not load quotations.");
  }
}

/** Creates the draft quotation (idempotent). Also returns the server's explanatory `message`. */
export async function createDraftQuotation(projectId: string) {
  try {
    const response = await axios.post<ApiEnvelope<CreateQuotationResultDto>>(
      endpoint("/odoo/quotations"),
      { projectId },
      jsonConfig,
    );
    return { ...unwrapResponse(response), message: response.data.message };
  } catch (error) {
    throw normalizeApiError(error, "Could not create the draft quotation.");
  }
}

export async function reconcileQuotation(quotationId: string) {
  try {
    const response = await axios.post<ApiEnvelope<CreateQuotationResultDto>>(
      endpoint(`/odoo/quotations/${quotationId}/reconcile`),
      {},
      jsonConfig,
    );
    return { ...unwrapResponse(response), message: response.data.message };
  } catch (error) {
    throw normalizeApiError(error, "Could not reconcile the quotation.");
  }
}
