/**
 * Auth form validation with Zod. Error messages use i18n keys.
 */
import { z } from "zod";

/** Align with register UI checklist and backend `validate_password_strength` special-char set. */
const passwordStrong = z.string().refine(
  (p) => /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*(),.?":{}|<>_\-+=[\]\\/'`~])/.test(p),
  "errors.weak_password"
);

export const loginSchema = z.object({
  email: z
    .string()
    .min(1, "errors.invalid_email")
    .email("errors.invalid_email"),
  password: z
    .string()
    .min(8, "errors.password_min"),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const registerSchema = z
  .object({
    full_name: z
      .string()
      .min(2, "errors.full_name_min")
      .max(50, "errors.full_name_max")
      .trim(),
    email: z
      .string()
      .min(1, "errors.invalid_email")
      .email("errors.invalid_email"),
    phone: z
      .string()
      .optional()
      .refine((s) => !s || s.length === 0 || /^[+]?[\d\s-]{8,20}$/.test(s), "errors.phone_invalid"),
    password: z
      .string()
      .min(8, "errors.password_min")
      .and(passwordStrong),
    confirm_password: z.string().min(1, "errors.password_match"),
    terms_agree: z.literal(true, { errorMap: () => ({ message: "errors.terms_required" }) }),
    marketing_emails: z.boolean().optional().default(false),
  })
  .refine((data) => data.password === data.confirm_password, {
    message: "errors.password_match",
    path: ["confirm_password"],
  });

export type RegisterInput = z.infer<typeof registerSchema>;

export function validateLogin(data: unknown): { success: true; data: LoginInput } | { success: false; errors: { email?: string; password?: string } } {
  const result = loginSchema.safeParse(data);
  if (result.success) {
    return { success: true, data: result.data };
  }
  const errors: { email?: string; password?: string } = {};
  const fieldErrors = result.error.flatten().fieldErrors;
  if (fieldErrors.email?.[0]) errors.email = fieldErrors.email[0];
  if (fieldErrors.password?.[0]) errors.password = fieldErrors.password[0];
  return { success: false, errors };
}

export type RegisterErrors = Partial<Record<keyof RegisterInput, string>>;

export function validateRegister(data: unknown): { success: true; data: RegisterInput } | { success: false; errors: RegisterErrors } {
  const result = registerSchema.safeParse(data);
  if (result.success) {
    return { success: true, data: result.data };
  }
  const errors: RegisterErrors = {};
  const fieldErrors = result.error.flatten().fieldErrors as Record<string, string[] | undefined>;
  (Object.keys(fieldErrors) as (keyof RegisterInput)[]).forEach((key) => {
    const first = fieldErrors[key]?.[0];
    if (first) errors[key] = first;
  });
  return { success: false, errors };
}

/** Password strength: weak / medium / strong for UI indicator. */
export function getPasswordStrength(password: string): "weak" | "medium" | "strong" {
  if (!password.length) return "weak";
  let score = 0;
  if (password.length >= 8) score++;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score++;
  if (/\d/.test(password)) score++;
  if (/[!@#$%^&*(),.?":{}|<>]/.test(password)) score++;
  if (password.length >= 12) score++;
  if (score <= 2) return "weak";
  if (score <= 4) return "medium";
  return "strong";
}

export const forgotPasswordSchema = z.object({
  email: z.string().min(1, "errors.invalid_email").email("errors.invalid_email"),
});

export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;

export function validateForgotPassword(data: unknown): { success: true; data: ForgotPasswordInput } | { success: false; errors: { email?: string } } {
  const result = forgotPasswordSchema.safeParse(data);
  if (result.success) return { success: true, data: result.data };
  const errors: { email?: string } = {};
  const fieldErrors = result.error.flatten().fieldErrors;
  if (fieldErrors.email?.[0]) errors.email = fieldErrors.email[0];
  return { success: false, errors };
}

export const resetPasswordSchema = z
  .object({
    password: z.string().min(8, "errors.password_min").and(passwordStrong),
    confirm_password: z.string().min(1, "errors.password_match"),
  })
  .refine((data) => data.password === data.confirm_password, {
    message: "errors.password_match",
    path: ["confirm_password"],
  });

export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

export type ResetPasswordErrors = Partial<Record<keyof ResetPasswordInput, string>>;

export function validateResetPassword(data: unknown): { success: true; data: ResetPasswordInput } | { success: false; errors: ResetPasswordErrors } {
  const result = resetPasswordSchema.safeParse(data);
  if (result.success) return { success: true, data: result.data };
  const errors: ResetPasswordErrors = {};
  const fieldErrors = result.error.flatten().fieldErrors as Record<string, string[] | undefined>;
  (Object.keys(fieldErrors) as (keyof ResetPasswordInput)[]).forEach((key) => {
    const first = fieldErrors[key]?.[0];
    if (first) errors[key] = first;
  });
  return { success: false, errors };
}
