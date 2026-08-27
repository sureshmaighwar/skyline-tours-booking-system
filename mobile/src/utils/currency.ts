/**
 * Default display currency (USD). Use formatCurrency() for all guest- and admin-facing prices.
 */
export const APP_CURRENCY_CODE = "USD" as const;

/** Short code for headers and compact UI (e.g. USD). */
export function currencyCode(): string {
  return APP_CURRENCY_CODE;
}

/**
 * Format amount in US dollars. Uses Intl when available.
 */
export function formatCurrency(amount: number | string, locale = "en-US"): string {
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
