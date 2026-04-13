/**
 * Contact form validation (Zod). Error keys match i18n (errors.*).
 */
import { z } from "zod";

const SUBJECTS = ["general", "booking", "payment", "maintenance", "complaint", "other"] as const;

export const contactFormSchema = z.object({
  name: z.string().min(2, "errors.full_name_min").max(255, "errors.full_name_max").trim(),
  email: z.string().min(1, "errors.invalid_email").email("errors.invalid_email"),
  phone: z.string().max(30).optional().refine((s) => !s || s.length === 0 || /^[+]?[\d\s-]{8,20}$/.test(s), "errors.phone_invalid"),
  subject: z.enum(SUBJECTS, { errorMap: () => ({ message: "errors.validation_error" }) }),
  message: z.string().min(10, "errors.validation_error").trim(),
});

export type ContactFormInput = z.infer<typeof contactFormSchema>;

export function validateContactForm(data: unknown): { success: true; data: ContactFormInput } | { success: false; errors: Partial<Record<keyof ContactFormInput, string>> } {
  const result = contactFormSchema.safeParse(data);
  if (result.success) return { success: true, data: result.data };
  const errors: Partial<Record<keyof ContactFormInput, string>> = {};
  const fieldErrors = result.error.flatten().fieldErrors as Record<string, string[] | undefined>;
  (Object.keys(fieldErrors) as (keyof ContactFormInput)[]).forEach((key) => {
    const first = fieldErrors[key]?.[0];
    if (first) errors[key] = first;
  });
  return { success: false, errors };
}
