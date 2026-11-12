/** Session, sign in and sign out. The API authenticates through an httpOnly cookie. */
import axios from "axios";
import type { ApiEnvelope, LoginInput, SessionUserDto } from "@/contracts";
import { credentialsConfig, endpoint, jsonConfig, normalizeApiError, unwrapResponse } from "./api-response";

/** The signed-in user. Rejects with a 401 `ApiError` when signed out. */
export async function getSession(signal?: AbortSignal) {
  try {
    return unwrapResponse(
      await axios.get<ApiEnvelope<SessionUserDto>>(endpoint("/auth/session"), { ...credentialsConfig, signal }),
    );
  } catch (error) {
    throw normalizeApiError(error, "Could not load your session.");
  }
}

export async function login(input: LoginInput) {
  try {
    return unwrapResponse(await axios.post<ApiEnvelope<SessionUserDto>>(endpoint("/auth/login"), input, jsonConfig));
  } catch (error) {
    throw normalizeApiError(error, "Could not sign you in.");
  }
}

export async function logout() {
  try {
    unwrapResponse(await axios.post<ApiEnvelope>(endpoint("/auth/logout"), {}, jsonConfig));
  } catch (error) {
    throw normalizeApiError(error, "Could not sign you out.");
  }
}
