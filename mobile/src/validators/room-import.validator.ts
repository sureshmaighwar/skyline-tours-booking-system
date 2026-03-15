/**
 * Room import validation (Zod) for admin bulk import. Error keys match i18n (errors.*).
 */
import { z } from "zod";

export const roomImportRowSchema = z.object({
  room_number: z.string().min(1, "errors.validation_error"),
  room_type: z.union([z.string(), z.number()]),
  price_per_night: z.union([z.number(), z.string()]).refine((v) => Number(v) >= 0, "errors.validation_error"),
  floor_number: z.union([z.number(), z.string()]).optional().transform((v) => (v === "" || v === undefined ? 1 : Number(v))),
  max_occupancy: z.union([z.number(), z.string()]).optional().transform((v) => (v === "" || v === undefined ? 1 : Number(v))),
  description: z.string().optional(),
  status: z.enum(["available", "booked", "maintenance"]).optional(),
});

export const roomImportSchema = z.object({
  rooms: z.array(roomImportRowSchema).min(1, "errors.validation_error"),
});

export type RoomImportRow = z.infer<typeof roomImportRowSchema>;
export type RoomImportInput = z.infer<typeof roomImportSchema>;

export function validateRoomImport(data: unknown): { success: true; data: RoomImportInput } | { success: false; errors: string[] } {
  const result = roomImportSchema.safeParse(data);
  if (result.success) return { success: true, data: result.data };
  const errors: string[] = result.error.flatten().formErrors ?? [];
  const fieldErrors = result.error.flatten().fieldErrors;
  Object.values(fieldErrors).forEach((arr) => { if (Array.isArray(arr)) arr.forEach((m) => m && errors.push(m)); });
  return { success: false, errors };
}
