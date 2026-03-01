const API_URL = process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:8000/api";

export function getApiUrl(): string {
  return API_URL.replace(/\/$/, "");
}

export {};
