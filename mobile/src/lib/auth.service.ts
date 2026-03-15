/**
 * Auth service using inlined api (mirrors shared/services/auth.service).
 */
import api from "./api";
import type { User } from "./types";

export function getProfile() {
  return api.get<User>("/auth/me/");
}
