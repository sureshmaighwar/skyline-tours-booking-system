/**
 * Payment validation: Luhn (card number), expiry, CVV, required fields.
 * Use with Zod for form schemas. Error keys match i18n (errors.card_invalid, etc.).
 */
import { z } from "zod";

/** Luhn algorithm for card number validation */
export function luhnCheck(value: string): boolean {
  const digits = value.replace(/\D/g, "");
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0;
  let even = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = parseInt(digits[i], 10);
    if (even) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    even = !even;
  }
  return sum % 10 === 0;
}

export function validateExpiry(expiry: string): boolean {
  const [mm, yy] = expiry.split("/").map((s) => s.trim());
  if (!mm || !yy) return false;
  const m = parseInt(mm, 10);
  const y = parseInt(yy.length === 2 ? `20${yy}` : yy, 10);
  if (m < 1 || m > 12) return false;
  const now = new Date();
  const exp = new Date(y, m, 0);
  return exp >= now;
}

/** Alias for use in reservation.validator and elsewhere. */
export const isValidExpiry = validateExpiry;

/** Detect card type from number pattern. */
export function getCardType(num: string): "visa" | "mastercard" | "amex" | "unknown" {
  const d = num.replace(/\D/g, "");
  if (/^4/.test(d)) return "visa";
  if (/^5[1-5]/.test(d)) return "mastercard";
  if (/^3[47]/.test(d)) return "amex";
  return "unknown";
}

export const cardNumberSchema = z
  .string()
  .min(13, "errors.card_invalid")
  .refine((v) => luhnCheck(v), "errors.card_invalid");

export const expirySchema = z
  .string()
  .regex(/^\d{1,2}\s*\/\s*\d{2,4}$/, "errors.expiry_invalid")
  .refine(validateExpiry, "errors.expiry_invalid");

export const cvvSchema = z
  .string()
  .min(3, "errors.cvv_invalid")
  .max(4, "errors.cvv_invalid")
  .regex(/^\d+$/, "errors.cvv_invalid");

export const paymentCardSchema = z.object({
  number: cardNumberSchema,
  expiry: expirySchema,
  cvv: cvvSchema,
  name: z.string().min(2, "errors.full_name_min"),
});

/** Matches Django `GUEST_PHONE_RE` so guest checkout does not pass client then fail on POST /reservations/. */
const GUEST_PHONE_INTL = /^\+?[1-9]\d{7,14}$/;

export const guestInfoSchema = z.object({
  fullName: z.string().min(2, "errors.full_name_min").max(50, "errors.full_name_max"),
  email: z.string().email("errors.invalid_email"),
  phone: z
    .string()
    .trim()
    .regex(GUEST_PHONE_INTL, "errors.guest_phone_invalid"),
  idPassport: z.string().min(5, "errors.id_passport_min").max(50, "errors.id_passport_max"),
  specialRequests: z.string().optional(),
  termsAgree: z.literal(true, { errorMap: () => ({ message: "errors.terms_required" }) }),
});

export const billingSchema = z.object({
  street: z.string().min(3, "errors.validation_error"),
  city: z.string().min(2, "errors.validation_error"),
  country: z.string().min(2, "errors.validation_error"),
  postalCode: z.string().min(3, "errors.validation_error"),
});

export type GuestInfoForm = z.infer<typeof guestInfoSchema>;
export type PaymentCardForm = z.infer<typeof paymentCardSchema>;
export type BillingForm = z.infer<typeof billingSchema>;
