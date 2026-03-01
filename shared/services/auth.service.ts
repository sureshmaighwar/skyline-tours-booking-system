import api from "./api";
import type { User } from "../types";

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface RegisterData {
  email: string;
  password: string;
  name?: string;
  phone?: string;
}

export interface TokenResponse {
  access: string;
  refresh: string;
  user?: User;
}

export interface PasswordResetRequest {
  email: string;
}

export interface PasswordResetConfirm {
  token: string;
  new_password: string;
}

export function login(credentials: LoginCredentials) {
  return api.post<TokenResponse>("/auth/login/", credentials);
}

export function register(userData: RegisterData) {
  return api.post<TokenResponse>("/auth/register/", userData);
}

export function logout() {
  return Promise.resolve();
}

export function getProfile() {
  return api.get<User>("/auth/me/");
}

export function updateProfile(data: Partial<User>) {
  return api.patch<User>("/auth/me/", data);
}

export function changePassword(data: { old_password: string; new_password: string }) {
  return api.post("/auth/password-change/", data);
}

export function requestPasswordReset(email: string) {
  return api.post("/auth/password-reset/", { email });
}

export function confirmPasswordReset(token: string, newPassword: string) {
  return api.post("/auth/password-reset/confirm/", { token, new_password: newPassword });
}
