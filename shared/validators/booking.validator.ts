import { z } from "zod";

export const guestInfoSchema = z.object({
  guest_count: z.number().int().min(1).optional(),
  special_requests: z.string().optional(),
});

export const bookingSchema = z.object({
  room: z.number().int().positive(),
  check_in_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD"),
  check_out_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD"),
  guest_count: z.number().int().min(1).optional(),
  special_requests: z.string().optional(),
});

export type BookingInput = z.infer<typeof bookingSchema>;
export type GuestInfoInput = z.infer<typeof guestInfoSchema>;
