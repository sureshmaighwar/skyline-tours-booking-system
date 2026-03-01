/**
 * Axios API client with interceptors. Platform-agnostic; base URL set by app.
 */
import axios, { type AxiosInstance, type InternalAxiosRequestConfig } from "axios";

let baseURL = "";

export function setApiBaseUrl(url: string): void {
  baseURL = url.replace(/\/$/, "");
}

export function getApiBaseUrl(): string {
  return baseURL || "http://localhost:8000/api";
}

export type TokenGetter = () => string | null | Promise<string | null>;

let tokenGetter: TokenGetter | null = null;

export function setTokenGetter(getter: TokenGetter): void {
  tokenGetter = getter;
}

const api: AxiosInstance = axios.create({
  baseURL: getApiBaseUrl(),
  headers: { "Content-Type": "application/json" },
  timeout: 15000,
});

api.interceptors.request.use(
  async (config: InternalAxiosRequestConfig) => {
    config.baseURL = getApiBaseUrl();
    const token = tokenGetter ? await (Promise.resolve(tokenGetter()) as Promise<string | null>) : null;
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (err) => Promise.reject(err)
);

api.interceptors.response.use(
  (res) => res,
  (err) => {
    const status = err.response?.status;
    if (status === 401) {
      // App can listen or clear auth
      err.isUnauthorized = true;
    }
    if (status === 403) {
      err.isForbidden = true;
    }
    if (status >= 500) {
      err.isServerError = true;
    }
    return Promise.reject(err);
  }
);

export default api;
