/** Dashboard counts, activity and upcoming target dates (live from the local database). */
import axios from "axios";
import type { ApiEnvelope, DashboardDto } from "@/contracts";
import { credentialsConfig, endpoint, normalizeApiError, unwrapResponse } from "./api-response";

export async function getDashboard(signal?: AbortSignal) {
  try {
    return unwrapResponse(
      await axios.get<ApiEnvelope<DashboardDto>>(endpoint("/dashboard"), { ...credentialsConfig, signal }),
    );
  } catch (error) {
    throw normalizeApiError(error, "Could not load the dashboard.");
  }
}
