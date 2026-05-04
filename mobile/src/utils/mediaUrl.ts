/**
 * Turn API-relative paths (/media/...) into absolute URLs for Image source.uri.
 * Expo web loads images from :8081; relative paths incorrectly hit the dev server and hang.
 */
import { getApiBaseUrlResolved } from "@/services/api";

const TRUSTED_IMAGE_HOSTS = [
  "staylinebooking.com",
  "www.staylinebooking.com",
  "stayline.com",
  "www.stayline.com",
  "images.unsplash.com",
];

export function getApiOrigin(): string {
  const base = getApiBaseUrlResolved().replace(/\/+$/, "");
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

function hostIsTrusted(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return TRUSTED_IMAGE_HOSTS.some((allowed) => host === allowed || host.endsWith(`.${allowed}`));
}

/**
 * Browsers may block third-party image responses (cookies/opaque response blocking).
 * Keep only trusted hosts so UI uses fallback image instead of noisy failing requests.
 */
export function isAllowedExternalImageUrl(u: string): boolean {
  const s = (u || "").trim();
  if (!s) return false;
  if (!/^https?:\/\//i.test(s)) return true; // relative/media paths are resolved to our API origin
  try {
    const parsed = new URL(s);
    return hostIsTrusted(parsed.hostname);
  } catch {
    return false;
  }
}

export function resolveRoomImageUrls(urls: string[] | null | undefined): string[] {
  if (!urls?.length) return [];
  return urls
    .map((x) => resolveApiAssetUrl(String(x)))
    .filter((u) => Boolean(u) && isAllowedExternalImageUrl(u));
}
