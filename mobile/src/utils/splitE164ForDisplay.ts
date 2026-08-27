/**
 * Split stored E.164 (or API phone string) into dial code + national digits for PhoneInput.
 * Uses libphonenumber-js so country matches the real number — prefix matching on COUNTRIES
 * can mis-attach shorter codes (e.g. +44 vs +92) when digits overlap in edge cases.
 */
import { parsePhoneNumberFromString } from "libphonenumber-js";

import { COUNTRIES, DEFAULT_COUNTRY } from "@/data/countries";

function splitStoredPhoneLegacy(full: string): { dial: string; national: string } {
  const trimmed = (full || "").trim();
  if (!trimmed) return { dial: DEFAULT_COUNTRY.dialCode, national: "" };
  const sorted = [...COUNTRIES].sort((a, b) => b.dialCode.length - a.dialCode.length);
  for (const c of sorted) {
    if (trimmed.startsWith(c.dialCode)) {
      return { dial: c.dialCode, national: trimmed.slice(c.dialCode.length).replace(/\D/g, "") };
    }
  }
  return { dial: DEFAULT_COUNTRY.dialCode, national: trimmed.replace(/\D/g, "") };
}

export function splitE164ForDisplay(full: string | null | undefined): { dial: string; national: string } {
  const trimmed = (full ?? "").trim();
  if (!trimmed) return { dial: DEFAULT_COUNTRY.dialCode, national: "" };

  let parsed = parsePhoneNumberFromString(trimmed);
  if (!parsed?.isValid()) {
    const asIntl = trimmed.startsWith("+") ? trimmed : `+${trimmed.replace(/^\++/, "")}`;
    parsed = parsePhoneNumberFromString(asIntl);
  }

  if (parsed?.isValid()) {
    const cc = parsed.countryCallingCode ?? "";
    const national = String(parsed.nationalNumber ?? "").replace(/\D/g, "");
    return { dial: cc ? `+${cc}` : DEFAULT_COUNTRY.dialCode, national };
  }

  return splitStoredPhoneLegacy(trimmed);
}
