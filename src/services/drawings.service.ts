/** Drawings and their immutable revision history. Files are only served through the authenticated API. */
import axios from "axios";
import type { ApiEnvelope, DrawingDto } from "@/contracts";
import { BASE_URL, credentialsConfig, endpoint, jsonConfig, normalizeApiError, unwrapResponse } from "./api-response";

export interface UploadRevisionInput {
  projectId: string;
  file: File;
  /** Add a revision to an existing drawing… */
  drawingId?: string;
  /** …or start a new drawing with this title. */
  title?: string;
  doorId?: string;
  note?: string;
}

export type RevisionAction = "submit" | "approve" | "reject" | "release";

export async function getDrawings(projectId: string, signal?: AbortSignal) {
  try {
    return unwrapResponse(
      await axios.get<ApiEnvelope<DrawingDto[]>>(endpoint(`/projects/${projectId}/drawings`), {
        ...credentialsConfig,
        signal,
      }),
    );
  } catch (error) {
    throw normalizeApiError(error, "Could not load drawings.");
  }
}

/** Uploads a NEW revision (multipart). Earlier revisions are never overwritten. */
export async function uploadRevision(input: UploadRevisionInput, onProgress?: (percent: number) => void) {
  const form = new FormData();
  form.set("file", input.file);
  if (input.drawingId) form.set("drawingId", input.drawingId);
  if (input.title) form.set("title", input.title);
  if (input.doorId) form.set("doorId", input.doorId);
  if (input.note) form.set("note", input.note);
  try {
    return unwrapResponse(
      await axios.post<ApiEnvelope<{ id: string; revisionCode: string; status: string }>>(
        endpoint(`/projects/${input.projectId}/drawings`),
        form,
        {
          ...credentialsConfig,
          onUploadProgress: (e) => {
            if (e.total) onProgress?.(Math.round((e.loaded / e.total) * 100));
          },
        },
      ),
    );
  } catch (error) {
    throw normalizeApiError(error, "Could not upload the drawing.");
  }
}

/** submit = any editor · approve / reject / release = Reviewer only (enforced by the API). */
export async function actOnRevision(revisionId: string, action: RevisionAction) {
  try {
    unwrapResponse(await axios.post<ApiEnvelope>(endpoint(`/drawings/revisions/${revisionId}/${action}`), {}, jsonConfig));
  } catch (error) {
    throw normalizeApiError(error, "Could not update the revision.");
  }
}

/** URL of the authenticated file route (for links / iframes). Works for every historical revision. */
export function revisionFileUrl(revisionId: string, inline = false) {
  return `${BASE_URL}/drawings/revisions/${revisionId}/file${inline ? "?inline=1" : ""}`;
}
