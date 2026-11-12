/**
 * AI-assisted specification review. Extraction only ever produces a DRAFT that needs human review;
 * approval is a separate, explicit, Reviewer-only call.
 */
import axios from "axios";
import type { ApiEnvelope, ExtractedDraft, ExtractionMethod, ExtractionMethodsDto, SpecificationDto } from "@/contracts";
import { credentialsConfig, endpoint, jsonConfig, normalizeApiError, unwrapResponse } from "./api-response";

/** Latest specification draft for a project, or `null` when nothing has been extracted yet. */
export async function getLatestSpecification(projectId: string, signal?: AbortSignal) {
  try {
    const spec = unwrapResponse(
      await axios.get<ApiEnvelope<SpecificationDto | undefined>>(endpoint(`/projects/${projectId}/specifications/latest`), {
        ...credentialsConfig,
        signal,
      }),
    );
    return spec ?? null;
  } catch (error) {
    throw normalizeApiError(error, "Could not load the specification.");
  }
}

/** Which extraction methods are available right now (rule-based is always available). */
export async function getExtractionMethods(signal?: AbortSignal) {
  try {
    return unwrapResponse(
      await axios.get<ApiEnvelope<ExtractionMethodsDto>>(endpoint("/specifications/methods"), { ...credentialsConfig, signal }),
    );
  } catch (error) {
    throw normalizeApiError(error, "Could not check the extraction methods.");
  }
}

export async function extractRequirements(input: { projectId: string; sourceText: string; method: ExtractionMethod }) {
  try {
    return unwrapResponse(
      await axios.post<ApiEnvelope<SpecificationDto>>(endpoint("/specifications/extract"), input, jsonConfig),
    );
  } catch (error) {
    throw normalizeApiError(error, "Could not extract requirements.");
  }
}

export async function saveSpecificationDraft(id: string, draft: ExtractedDraft) {
  try {
    unwrapResponse(await axios.patch<ApiEnvelope>(endpoint(`/specifications/${id}`), { draft }, jsonConfig));
  } catch (error) {
    throw normalizeApiError(error, "Could not save the draft.");
  }
}

export async function approveSpecification(id: string, draft: ExtractedDraft) {
  try {
    unwrapResponse(await axios.post<ApiEnvelope>(endpoint(`/specifications/${id}/approve`), { draft }, jsonConfig));
  } catch (error) {
    throw normalizeApiError(error, "Could not approve the schedule.");
  }
}

/** Approves one door of the draft; the others stay pending. */
export async function approveSpecificationDoor(id: string, reference: string, draft: ExtractedDraft) {
  try {
    return unwrapResponse(
      await axios.post<ApiEnvelope<{ approved: number; total: number; complete: boolean }>>(
        endpoint(`/specifications/${id}/doors/${encodeURIComponent(reference)}/approve`),
        { draft },
        jsonConfig,
      ),
    );
  } catch (error) {
    throw normalizeApiError(error, "Could not approve the door.");
  }
}

export async function returnSpecification(id: string, note: string) {
  try {
    unwrapResponse(await axios.post<ApiEnvelope>(endpoint(`/specifications/${id}/return`), { note }, jsonConfig));
  } catch (error) {
    throw normalizeApiError(error, "Could not return the draft.");
  }
}
