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

const LOCAL_DEV_HOSTS = new Set(["localhost", "127.0.0.1", "0.0.0.0", "[::1]"]);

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

function hostMatchesApiOrigin(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (LOCAL_DEV_HOSTS.has(h)) return true;
  try {
    const apiHost = new URL(getApiOrigin()).hostname.toLowerCase();
    return h === apiHost;
  } catch {
    return false;
  }
}

/**
 * Browsers may block third-party image responses (cookies/opaque response blocking).
 * Allow our API/media host (dev + prod) and a small CDN allowlist.
 */
export function isAllowedExternalImageUrl(u: string): boolean {
  const s = (u || "").trim();
  if (!s) return false;
  if (!/^https?:\/\//i.test(s)) return true;
  try {
    const parsed = new URL(s);
    if (hostMatchesApiOrigin(parsed.hostname)) return true;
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

/** Smaller image URL for list cards and thumbnails (reduces LCP on /rooms). */
export function thumbnailImageUrl(url: string, width = 640, quality = 75): string {
  const u = (url ?? "").trim();
  if (!u) return u;
  if (/images\.unsplash\.com/i.test(u)) {
    if (/[?&]w=/i.test(u)) return u;
    const sep = u.includes("?") ? "&" : "?";
    return `${u}${sep}w=${width}&q=${quality}`;
  }
  if (/^https?:\/\//i.test(u) && (/\/media\//i.test(u) || /\.(jpe?g|png|webp|gif)(\?|$)/i.test(u))) {
    if (/[?&]w=/i.test(u)) return u;
    const sep = u.includes("?") ? "&" : "?";
    return `${u}${sep}w=${width}`;
  }
  return u;
}
