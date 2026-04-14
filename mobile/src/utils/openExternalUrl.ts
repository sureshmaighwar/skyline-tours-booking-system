/**
 * Open https URLs with safe checks (no throw to callers — returns { ok, reason }).
 */
import { Linking } from "react-native";

export type OpenUrlResult = { ok: true } | { ok: false; reason: "empty" | "invalid_scheme" | "cannot_open" | "failed" };

export async function openExternalUrl(url: string | null | undefined): Promise<OpenUrlResult> {
  const u = (url ?? "").trim();
  if (!u) return { ok: false, reason: "empty" };
  const lower = u.toLowerCase();
  if (!lower.startsWith("https://") && !lower.startsWith("http://")) {
    return { ok: false, reason: "invalid_scheme" };
  }
  try {
    const supported = await Linking.canOpenURL(u);
    if (!supported) return { ok: false, reason: "cannot_open" };
    await Linking.openURL(u);
    return { ok: true };
  } catch {
    return { ok: false, reason: "failed" };
  }
}
