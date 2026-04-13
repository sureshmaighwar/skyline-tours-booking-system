/**
 * Turn API-relative paths (/media/...) into absolute URLs for Image source.uri.
 * Expo web loads images from :8081; relative paths incorrectly hit the dev server and hang.
 */
const DEFAULT_API = "http://localhost:8000/api";

export function getApiOrigin(): string {
  const base = (process.env.EXPO_PUBLIC_API_URL || DEFAULT_API).replace(/\/+$/, "");
  return base.replace(/\/api$/i, "");
}

export function resolveApiAssetUrl(u: string | null | undefined): string {
  const s = (u ?? "").trim();
  if (!s) return "";
  if (/^https?:\/\//i.test(s)) return s;
  if (s.startsWith("//")) return `https:${s}`;
  const origin = getApiOrigin();
  if (s.startsWith("/")) return `${origin}${s}`;
  return `${origin}/media/${s.replace(/^\/+/, "")}`;
}

export function resolveRoomImageUrls(urls: string[] | null | undefined): string[] {
  if (!urls?.length) return [];
  return urls.map((x) => resolveApiAssetUrl(String(x))).filter(Boolean);
}
