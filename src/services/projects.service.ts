/** Projects: list (cursor-paginated), details, create and update. */
import axios from "axios";
import type {
  ApiEnvelope,
  Paginated,
  ProjectDetailDto,
  ProjectInputDto,
  ProjectListParams,
  ProjectSummaryDto,
} from "@/contracts";
import { credentialsConfig, endpoint, jsonConfig, normalizeApiError, unwrapResponse } from "./api-response";

/** One page of projects. Pass the previous page's `nextCursor` to continue. */
export async function getProjects(params: ProjectListParams = {}, signal?: AbortSignal) {
  try {
    return unwrapResponse(
      await axios.get<ApiEnvelope<Paginated<ProjectSummaryDto>>>(endpoint("/projects"), {
        ...credentialsConfig,
        params: {
          ...(params.q ? { q: params.q } : {}),
          ...(params.status ? { status: params.status } : {}),
          ...(params.cursor ? { cursor: params.cursor } : {}),
          limit: params.limit ?? 50,
        },
        signal,
      }),
    );
  } catch (error) {
    throw normalizeApiError(error, "Could not load projects.");
  }
}

export async function getProject(id: string, signal?: AbortSignal) {
  try {
    return unwrapResponse(
      await axios.get<ApiEnvelope<ProjectDetailDto>>(endpoint(`/projects/${id}`), { ...credentialsConfig, signal }),
    );
  } catch (error) {
    throw normalizeApiError(error, "Could not load this project.");
  }
}

export async function createProject(input: ProjectInputDto) {
  try {
    return unwrapResponse(await axios.post<ApiEnvelope<ProjectDetailDto>>(endpoint("/projects"), input, jsonConfig));
  } catch (error) {
    throw normalizeApiError(error, "Could not create the project.");
  }
}

export async function updateProject(id: string, input: ProjectInputDto) {
  try {
    return unwrapResponse(
      await axios.patch<ApiEnvelope<ProjectDetailDto>>(endpoint(`/projects/${id}`), input, jsonConfig),
    );
  } catch (error) {
    throw normalizeApiError(error, "Could not update the project.");
  }
}
