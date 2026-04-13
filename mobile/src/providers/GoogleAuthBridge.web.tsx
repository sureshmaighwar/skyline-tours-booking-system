import type { ReactNode } from "react";

import { GoogleOAuthProvider } from "@react-oauth/google";

/**
 * Web: wraps the app so `useGoogleLogin` / GIS work.
 * `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` must be an OAuth 2.0 **Web application** client ID
 * (Google Cloud Console → Credentials), with this app’s origin in Authorized JavaScript origins
 * (e.g. http://localhost:8081 for Expo web). Mismatch causes Google error 400 redirect_uri_mismatch.
 */
export function GoogleAuthBridge({ children }: { children: ReactNode }) {
  const id = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim();
  if (!id) {
    return <>{children}</>;
  }
  return <GoogleOAuthProvider clientId={id}>{children}</GoogleOAuthProvider>;
}
