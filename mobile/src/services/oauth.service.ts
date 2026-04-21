/**
 * Google / Facebook OAuth → Django JWT (`/auth/google/`, `/auth/facebook/`).
 * - Google: send **id_token** (GIS / native Google Sign-In). Backend verifies with GOOGLE_OAUTH_CLIENT_ID.
 * - Facebook: send **access_token** (Graph user token).
 */
import { Platform } from "react-native";

import * as AuthSession from "expo-auth-session";
import * as WebBrowser from "expo-web-browser";

import type { User } from "@/shared";

import { api, type StaylineAxiosRequestConfig } from "./api";
import { persistOAuthTokens } from "./auth.service";

WebBrowser.maybeCompleteAuthSession();

/** Facebook Login Graph API version (dialog + token exchange expectations). */
const FACEBOOK_OAUTH_VERSION = "v21.0";

export type OAuthResult = { user: User; access: string; refresh: string };

/**
 * Facebook returns #error=... on failed OAuth; Expo reports type "success" with params.error.
 * "App not active" is a Meta dashboard issue (dev mode / testers / Live), not app code.
 */
function facebookBrowserOAuthFailureKey(result: AuthSession.AuthSessionResult): string | null {
  if (result.type === "error") {
    const params = "params" in result && result.params ? result.params : undefined;
    const desc = String(params?.error_description ?? "").toLowerCase();
    if (desc.includes("not active") || desc.includes("not accessible") || desc.includes("app developer")) {
      return "auth.oauth.facebook_app_inactive";
    }
    return "auth.oauth.facebook_error";
  }
  if (result.type === "success" && result.params?.error) {
    const desc = String(result.params.error_description ?? "").toLowerCase();
    if (
      desc.includes("not active") ||
      desc.includes("not accessible") ||
      desc.includes("cannot login") ||
      desc.includes("app developer")
    ) {
      return "auth.oauth.facebook_app_inactive";
    }
    return "auth.oauth.facebook_error";
  }
  return null;
}

function parseAuthResponse(data: unknown): OAuthResult {
  const d = data as {
    access?: string;
    refresh?: string;
    user?: User;
    data?: { user?: User; tokens?: { access?: string; refresh?: string } };
  };
  const access = d.access ?? d.data?.tokens?.access;
  const refresh = d.refresh ?? d.data?.tokens?.refresh ?? d.access ?? d.data?.tokens?.access;
  const user = d.user ?? d.data?.user;
  if (!access || !user || typeof user !== "object") {
    throw new Error("errors.server_error");
  }
  return { user, access, refresh: refresh || access };
}

const skipAuth = { skipAuth: true } as StaylineAxiosRequestConfig;

/** Longer than default — matches api interceptor for `/auth/google/` / `/auth/facebook/`. */
const oauthPostConfig = { ...skipAuth, timeout: 90_000 } as StaylineAxiosRequestConfig;

/** POST with id_token (JWT from Google Identity Services or native Sign-In). */
export async function loginWithGoogleIdToken(idToken: string): Promise<OAuthResult> {
  const { data } = await api.post<unknown>(
    "/auth/google/",
    { id_token: idToken },
    oauthPostConfig
  );
  const out = parseAuthResponse(data);
  await persistOAuthTokens(out.access, out.refresh);
  return out;
}

/** POST with OAuth2 access_token (e.g. from AuthSession). */
export async function loginWithGoogleAccessToken(accessToken: string): Promise<OAuthResult> {
  const { data } = await api.post<unknown>(
    "/auth/google/",
    { access_token: accessToken },
    oauthPostConfig
  );
  const out = parseAuthResponse(data);
  await persistOAuthTokens(out.access, out.refresh);
  return out;
}

export async function loginWithFacebookAccessToken(accessToken: string): Promise<OAuthResult> {
  const { data } = await api.post<unknown>(
    "/auth/facebook/",
    { access_token: accessToken },
    oauthPostConfig
  );
  const out = parseAuthResponse(data);
  await persistOAuthTokens(out.access, out.refresh);
  return out;
}

function loadGoogleSignIn() {
  try {
    return require("@react-native-google-signin/google-signin") as typeof import("@react-native-google-signin/google-signin");
  } catch {
    return null;
  }
}

function loadFbsdk() {
  try {
    return require("react-native-fbsdk-next") as typeof import("react-native-fbsdk-next");
  } catch {
    return null;
  }
}

/**
 * Native: @react-native-google-signin/google-signin (needs dev build + `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`).
 */
export async function loginWithGoogleNative(): Promise<OAuthResult> {
  const mod = loadGoogleSignIn();
  const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim();
  if (!mod || !webClientId) {
    throw new Error("auth.oauth.native_unavailable");
  }
  const { GoogleSignin, statusCodes } = mod;
  GoogleSignin.configure({
    webClientId,
    offlineAccess: true,
    forceCodeForRefreshToken: true,
  });
  try {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const userInfo = await GoogleSignin.signIn();
    const idToken = (userInfo as { idToken?: string | null }).idToken;
    if (!idToken) {
      throw new Error("errors.server_error");
    }
    return loginWithGoogleIdToken(idToken);
  } catch (e) {
    const code = (e as { code?: string })?.code;
    if (code === statusCodes.SIGN_IN_CANCELLED) {
      throw new Error("auth.oauth.cancelled");
    }
    throw e instanceof Error ? e : new Error("auth.oauth.google_error");
  }
}

/** Native: react-native-fbsdk-next (needs dev build + Facebook app id). */
export async function loginWithFacebookNative(): Promise<OAuthResult> {
  const mod = loadFbsdk();
  const appId = process.env.EXPO_PUBLIC_FACEBOOK_APP_ID?.trim();
  if (!mod || !appId) {
    throw new Error("auth.oauth.native_unavailable");
  }
  const { LoginManager, AccessToken, Settings } = mod;
  Settings.setAppID(appId);
  Settings.initializeSDK();
  const result = await LoginManager.logInWithPermissions(["public_profile", "email"]);
  if (result.isCancelled) {
    throw new Error("auth.oauth.cancelled");
  }
  const token = await AccessToken.getCurrentAccessToken();
  const at = token?.accessToken;
  if (!at) {
    throw new Error("auth.oauth.facebook_error");
  }
  return loginWithFacebookAccessToken(at);
}

/**
 * Web / fallback: Facebook OAuth implicit flow via expo-auth-session.
 * Add redirect URI to Meta app (e.g. `stayline://fbredirect` and Expo web URL).
 */
export async function loginWithFacebookBrowserOAuth(): Promise<OAuthResult> {
  const appId = process.env.EXPO_PUBLIC_FACEBOOK_APP_ID?.trim();
  if (!appId) {
    throw new Error("auth.oauth.not_configured");
  }

  const redirectUri = AuthSession.makeRedirectUri({
    scheme: "stayline",
    path: "fbredirect",
    preferLocalhost: true,
  });

  const request = new AuthSession.AuthRequest({
    clientId: appId,
    scopes: ["public_profile", "email"],
    redirectUri,
    responseType: AuthSession.ResponseType.Token,
  });

  const discovery = {
    authorizationEndpoint: `https://www.facebook.com/${FACEBOOK_OAUTH_VERSION}/dialog/oauth`,
  };

  const result = await request.promptAsync(discovery);

  if (result.type === "cancel" || result.type === "dismiss") {
    throw new Error("auth.oauth.cancelled");
  }

  const failKey = facebookBrowserOAuthFailureKey(result);
  if (failKey) {
    throw new Error(failKey);
  }

  if (result.type !== "success") {
    throw new Error("auth.oauth.facebook_error");
  }

  const accessToken = result.params.access_token as string | undefined;
  if (!accessToken) {
    throw new Error("auth.oauth.facebook_error");
  }

  return loginWithFacebookAccessToken(accessToken);
}

export async function loginWithFacebookFromUi(): Promise<OAuthResult> {
  const mod = Platform.OS !== "web" ? loadFbsdk() : null;
  const appId = process.env.EXPO_PUBLIC_FACEBOOK_APP_ID?.trim();
  if (mod && appId) {
    try {
      return await loginWithFacebookNative();
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      if (msg === "auth.oauth.cancelled") {
        throw e;
      }
      /* Expo Go / missing native config: fall back to in-app browser OAuth */
    }
  }
  return loginWithFacebookBrowserOAuth();
}

export async function oauthProviderLogout(): Promise<void> {
  try {
    if (Platform.OS !== "web") {
      const g = loadGoogleSignIn();
      if (g?.GoogleSignin) {
        await g.GoogleSignin.signOut();
      }
      const fb = loadFbsdk();
      if (fb?.LoginManager) {
        fb.LoginManager.logOut();
      }
    }
  } catch {
    /* non-fatal */
  }
}
