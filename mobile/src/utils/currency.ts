/**
 * Default currency for Egypt operations (Stayline). Use formatCurrency() for all guest-facing prices.
 */
export const APP_CURRENCY_CODE = "EGP" as const;

/** Short code for headers and compact UI (e.g. EGP). */
export function currencyCode(): string {
  return APP_CURRENCY_CODE;
}

/**
 * Format amount in Egyptian Pounds. Uses Intl when available.
 */
export function formatCurrency(amount: number | string, locale = "en-EG"): string {
  const n = typeof amount === "string" ? parseFloat(amount) : amount;
  if (Number.isNaN(n)) return formatCurrency(0, locale);
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: APP_CURRENCY_CODE,
      maximumFractionDigits: Number.isInteger(n) ? 0 : 2,
      minimumFractionDigits: 0,
    }).format(n);
  } catch {
    return `${APP_CURRENCY_CODE} ${n.toFixed(Number.isInteger(n) ? 0 : 2)}`;
  }
}

/** Numeric amount only (for accessibility strings that already mention currency). */
export function formatAmountNumber(amount: number | string): string {
  const n = typeof amount === "string" ? parseFloat(amount) : amount;
  if (Number.isNaN(n)) return "0";
  return Number.isInteger(n) ? String(n) : n.toFixed(2);
}
