/**
 * Profile API: GET/PUT /auth/profile/ (axios baseURL includes `/api`).
 * Uses mobile api (authenticated). Falls back to auth store user if endpoint missing.
 */
import type { User } from "@/lib/types";

import { api } from "./api";
import { updateAuthenticatedProfile, type ProfileUpdatePayload } from "./auth.service";

export interface ProfileResponse extends User {
  firstname?: string;
  lastname?: string;
  first_name?: string;
  last_name?: string;
  date_of_birth?: string | null;
  email_verified?: boolean;
  phone_verified?: boolean;
  id_verified?: boolean;
  avatar?: string | null;
  date_joined?: string;
}

function unwrapProfile<T>(body: unknown): T {
  const b = body as { success?: boolean; data?: T } | T;
  if (b && typeof b === "object" && "success" in b && "data" in b && (b as { data?: T }).data !== undefined) {
    return (b as { data: T }).data;
  }
  return b as T;
}

export type UpdateProfilePayload = ProfileUpdatePayload;

/**
 * GET /api/auth/profile/. Returns current user profile.
 * On 404 or not implemented, returns null (caller can use auth store user).
 */
export async function getProfile(): Promise<ProfileResponse | null> {
  try {
    const { data } = await api.get<unknown>("/auth/profile/");
    return unwrapProfile<ProfileResponse>(data);
  } catch (err: any) {
    if (err.response?.status === 404 || err.response?.status === 501) return null;
    throw err;
  }
}

/**
 * PUT /api/auth/profile/. Updates profile. Returns updated profile.
 * Backend may accept partial; merge with existing on client if needed.
 */
export async function updateProfile(payload: UpdateProfilePayload): Promise<ProfileResponse> {
  return updateAuthenticatedProfile(payload) as Promise<ProfileResponse>;
}
