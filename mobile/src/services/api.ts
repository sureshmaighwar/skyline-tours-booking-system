import axios from "axios";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

// Access token key in secure store
export const TOKEN_KEY = "stayline_access_token";
export const REFRESH_TOKEN_KEY = "stayline_refresh_token";

const baseURL = process.env.EXPO_PUBLIC_API_URL || "http://localhost:8000/api";

export const api = axios.create({
  baseURL,
  headers: {
    "Content-Type": "application/json",
    Accept: "application/json",
  },
  timeout: 10000,
});

// Request Interceptor: Attach JWT Token; allow FormData to set Content-Type
api.interceptors.request.use(
  async (config) => {
    if (config.data instanceof FormData) {
      delete config.headers["Content-Type"];
    }
    if (Platform.OS !== "web") {
      try {
        const token = await SecureStore.getItemAsync(TOKEN_KEY);
        if (token) {
          config.headers.Authorization = `Bearer ${token}`;
        }
      } catch (error) {
        console.error("Error fetching token from SecureStore", error);
      }
    } else {
      // Fallback for web (localStorage)
      const token = localStorage.getItem(TOKEN_KEY);
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response Interceptor: Handle 401s, Token Refresh
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    // If error is 401 (Unauthorized) and not already retrying
    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;

      try {
        let refreshToken = null;
        if (Platform.OS !== "web") {
          refreshToken = await SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
        } else {
          refreshToken = localStorage.getItem(REFRESH_TOKEN_KEY);
        }

        if (refreshToken) {
          // Attempt refresh
          const response = await axios.post(`${baseURL}/auth/token/refresh/`, {
            refresh: refreshToken,
          });

          const newAccessToken = response.data.access;

          // Save new token
          if (Platform.OS !== "web") {
            await SecureStore.setItemAsync(TOKEN_KEY, newAccessToken);
          } else {
            localStorage.setItem(TOKEN_KEY, newAccessToken);
          }

          // Retry original request with new token
          originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
          return api(originalRequest);
        }
      } catch (refreshError) {
        // If refresh fails, clear tokens (logout)
        if (Platform.OS !== "web") {
          await SecureStore.deleteItemAsync(TOKEN_KEY);
          await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY);
        } else {
          localStorage.removeItem(TOKEN_KEY);
          localStorage.removeItem(REFRESH_TOKEN_KEY);
        }
      }
    }

    return Promise.reject(error);
  }
);
