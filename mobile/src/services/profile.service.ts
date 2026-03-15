/**
 * Profile API: GET/PUT /api/auth/profile/.
 * Uses mobile api (authenticated). Falls back to auth store user if endpoint missing.
 */
import { api } from "./api";
import type { User } from "@/shared";

export interface ProfileResponse extends User {
  first_name?: string;
  last_name?: string;
  date_of_birth?: string | null;
  email_verified?: boolean;
  phone_verified?: boolean;
  id_verified?: boolean;
  avatar?: string | null;
}

export interface UpdateProfilePayload {
  name?: string;
  first_name?: string;
  last_name?: string;
  phone?: string;
  date_of_birth?: string | null;
}

/**
 * GET /api/auth/profile/. Returns current user profile.
 * On 404 or not implemented, returns null (caller can use auth store user).
 */
export async function getProfile(): Promise<ProfileResponse | null> {
  try {
    const { data } = await api.get<ProfileResponse>("/auth/profile/");
    return data;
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
  const { data } = await api.put<ProfileResponse>("/auth/profile/", payload);
  return data;
}
