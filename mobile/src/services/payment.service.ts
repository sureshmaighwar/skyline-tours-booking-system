import { getErrorMessage, withRetry } from "@/utils/errorHandler";
/**
 * Mock payment service. Simulates gateway response after ~2s.
 * Replace this module with real gateway (Stripe, etc.) when integrating.
 * Keep the same interface: processPayment(paymentData) => Promise<{ success, reference?, errorCode?, message? }>.
 * Guest-facing amounts use USD (see APP_CURRENCY_CODE in utils/currency).
 *
 * Future: Set GATEWAY_ENDPOINT in .env and call actual API here.
 */

export interface ProcessPaymentData {
  amount: number;
  currency: string;
  paymentMethod: "card" | "paypal" | "cash" | "bank";
  cardNumberLast4?: string;
  /** For backend: reservation id or reference */
  reservationReference?: string;
  /** @deprecated Use `reservationReference`. */
  bookingReference?: string;
}

export interface ProcessPaymentResult {
  success: boolean;
  /** Transaction or reservation reference */
  reference?: string;
  /** For i18n: insufficient_funds | card_declined | generic */
  errorCode?: "insufficient_funds" | "card_declined" | "generic";
  message?: string;
}

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Simulates payment processing. 80% success, 10% insufficient_funds, 10% card_declined.
 * Replace with: return api.post(process.env.EXPO_PUBLIC_GATEWAY_ENDPOINT + '/charge', paymentData);
 */
export async function processPayment(
  paymentData: ProcessPaymentData
): Promise<ProcessPaymentResult> {
  try {
    return await withRetry(async () => {
      // Pay at property / cash — no card gateway; never simulate card failures.
      if (paymentData.paymentMethod === "cash") {
        await delay(400);
        return {
          success: true,
          reference: paymentData.reservationReference ?? paymentData.bookingReference,
        };
      }
      // PayPal (or other non-card) — stub success until a real PSP is wired.
      if (paymentData.paymentMethod === "paypal") {
        await delay(800);
        return {
          success: true,
          reference: paymentData.reservationReference ?? `STL-${Date.now().toString(36).toUpperCase()}`,
        };
      }

      await delay(2000);
      const r = Math.random();
      if (r < 0.8) {
        return {
          success: true,
          reference: `STL-${Date.now().toString(36).toUpperCase()}`,
        };
      }
      if (r < 0.9) {
        return {
          success: false,
          errorCode: "insufficient_funds",
          message: "Insufficient funds",
        };
      }
      return {
        success: false,
        errorCode: "card_declined",
        message: "Card declined",
      };
    });
  } catch (error) {
    return {
      success: false,
      errorCode: "generic",
      message: getErrorMessage(error),
    };
  }
}
