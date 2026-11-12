/** Preliminary BOM & costing inputs. Totals are always recomputed server-side from these inputs. */
import axios from "axios";
import type { ApiEnvelope, CostingDto, CostingInputDto } from "@/contracts";
import { credentialsConfig, endpoint, jsonConfig, normalizeApiError, unwrapResponse } from "./api-response";

export async function getCosting(projectId: string, signal?: AbortSignal) {
  try {
    return unwrapResponse(
      await axios.get<ApiEnvelope<CostingDto>>(endpoint(`/projects/${projectId}/costing`), {
        ...credentialsConfig,
        signal,
      }),
    );
  } catch (error) {
    throw normalizeApiError(error, "Could not load costing.");
  }
}

export async function saveCosting(projectId: string, input: CostingInputDto) {
  try {
    unwrapResponse(await axios.put<ApiEnvelope>(endpoint(`/projects/${projectId}/costing`), input, jsonConfig));
  } catch (error) {
    throw normalizeApiError(error, "Could not save costing.");
  }
}
