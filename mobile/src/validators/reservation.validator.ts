import { z } from "zod";

import { luhnCheck, isValidExpiry } from "./payment.validator";

export const guestInfoSchema = z.object({
  fullName: z.string().min(2, "errors.full_name_min").max(50, "errors.full_name_max"),
  email: z.string().email("errors.invalid_email"),
  phone: z.string().min(8, "errors.phone_invalid").regex(/^[+]?[\d\s-]+$/, "errors.phone_invalid"),
  idPassport: z.string().optional(),
  specialRequests: z.string().optional(),
  termsAgree: z.literal(true, { errorMap: () => ({ message: "errors.terms_required" }) }),
});

export const cardDetailsSchema = z.object({
  number: z.string().min(13, "errors.card_invalid").refine((v) => luhnCheck(v), { message: "errors.card_invalid" }),
  expiry: z.string().min(4, "errors.expiry_invalid").refine((v) => isValidExpiry(v), { message: "errors.expiry_invalid" }),
  cvv: z.string().min(3, "errors.cvv_invalid").max(4, "errors.cvv_invalid").regex(/^\d+$/, "errors.cvv_invalid"),
  cardholderName: z.string().min(2, "errors.full_name_min"),
  saveCard: z.boolean().optional(),
});

export const billingAddressSchema = z.object({
  street: z.string().min(3, "errors.validation_error"),
  city: z.string().min(2, "errors.validation_error"),
  country: z.string().min(2, "errors.validation_error"),
  postalCode: z.string().min(3, "errors.validation_error"),
});

export const paymentFormSchema = z
  .object({
    method: z.enum(["card", "paypal", "cash", "bank"]),
    card: cardDetailsSchema.optional(),
    billingAddress: billingAddressSchema.optional(),
    paymentTermsAgree: z.boolean().optional(),
  })
  .refine(
    (data) => {
      if (data.method === "card") return data.card && data.billingAddress && data.paymentTermsAgree;
      return true;
    },
    { message: "errors.validation_error", path: ["paymentTermsAgree"] }
  );

export const reservationSchema = z.object({
  roomId: z.union([z.string(), z.number()]),
  checkIn: z.string().min(1, "errors.validation_error"),
  checkOut: z.string().min(1, "errors.validation_error"),
  adults: z.number().min(1).optional(),
  children: z.number().min(0).optional(),
  specialRequests: z.string().optional(),
});

export type GuestInfoForm = z.infer<typeof guestInfoSchema>;
export type CardDetailsForm = z.infer<typeof cardDetailsSchema>;
export type BillingAddressForm = z.infer<typeof billingAddressSchema>;
export type PaymentForm = z.infer<typeof paymentFormSchema>;
export type ReservationForm = z.infer<typeof reservationSchema>;
