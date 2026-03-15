const CURRENCY_SYMBOLS: Record<string, string> = {
  USD: "$",
  EUR: "euro",
  GBP: "pound",
  SAR: "SAR",
  AED: "AED",
  PKR: "Rs",
  INR: "Rs",
};

export function formatCurrency(
  amount: number,
  currency = "USD",
  locale = "en",
  opts?: { minimumFractionDigits?: number; maximumFractionDigits?: number }
): string {
  const symbol = CURRENCY_SYMBOLS[currency] ?? currency + " ";
  const formatter = new Intl.NumberFormat(locale, {
    minimumFractionDigits: opts?.minimumFractionDigits ?? 0,
    maximumFractionDigits: opts?.maximumFractionDigits ?? 2,
  });
  return symbol + formatter.format(amount);
}

export function getCurrencySymbol(currency: string): string {
  return CURRENCY_SYMBOLS[currency] ?? currency;
}
