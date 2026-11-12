/** Door & hardware schedule for one project. */
import axios from "axios";
import type { ApiEnvelope, DoorDto, DoorInputDto } from "@/contracts";
import { credentialsConfig, endpoint, jsonConfig, normalizeApiError, unwrapResponse } from "./api-response";

export async function getDoors(projectId: string, signal?: AbortSignal) {
  try {
    return unwrapResponse(
      await axios.get<ApiEnvelope<DoorDto[]>>(endpoint(`/projects/${projectId}/doors`), { ...credentialsConfig, signal }),
    );
  } catch (error) {
    throw normalizeApiError(error, "Could not load the door schedule.");
  }
}

export async function createDoor(projectId: string, input: DoorInputDto) {
  try {
    return unwrapResponse(
      await axios.post<ApiEnvelope<{ id: string }>>(endpoint(`/projects/${projectId}/doors`), input, jsonConfig),
    );
  } catch (error) {
    throw normalizeApiError(error, "Could not add the door.");
  }
}

export async function updateDoor(projectId: string, doorId: string, input: DoorInputDto) {
  try {
    unwrapResponse(await axios.put<ApiEnvelope>(endpoint(`/projects/${projectId}/doors/${doorId}`), input, jsonConfig));
  } catch (error) {
    throw normalizeApiError(error, "Could not update the door.");
  }
}

export async function deleteDoor(projectId: string, doorId: string) {
  try {
    unwrapResponse(await axios.delete<ApiEnvelope>(endpoint(`/projects/${projectId}/doors/${doorId}`), credentialsConfig));
  } catch (error) {
    throw normalizeApiError(error, "Could not remove the door.");
  }
}

export async function approveDoor(projectId: string, doorId: string) {
  try {
    unwrapResponse(
      await axios.post<ApiEnvelope>(endpoint(`/projects/${projectId}/doors/${doorId}/approve`), {}, jsonConfig),
    );
  } catch (error) {
    throw normalizeApiError(error, "Could not approve the door.");
  }
}
