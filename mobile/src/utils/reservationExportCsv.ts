import type { AdminReservation } from "@/services/admin.service";

function escCell(s: string): string {
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function reservationsToCsv(rows: AdminReservation[]): string {
  const headers = [
    "id",
    "reference",
    "guest",
    "email",
    "phone",
    "check_in",
    "check_out",
    "room",
    "total",
    "reservation_status",
    "payment_status",
    "ota_source",
  ];
  const lines = [headers.join(",")];
  for (const r of rows) {
    const ref = r.reservation_reference ?? r.booking_reference ?? `RES-${String(r.id).padStart(8, "0")}`;
    const guest =
      `${r.guest_first_name ?? ""} ${r.guest_last_name ?? ""}`.trim() ||
      `${r.user?.first_name ?? ""} ${r.user?.last_name ?? ""}`.trim();
    const email = r.guest_email || r.user?.email || "";
    const phone = r.guest_phone || r.user?.phone || "";
    const room = r.room?.room_number ?? String(r.room_id);
    const total = String(r.total_price ?? r.total_payment ?? "");
    const st = r.reservation_status ?? r.booking_status ?? "";
    const pay = r.payment_status ?? "";
    const ota = r.ota_source ?? "";
    const ci = r.check_in_date ?? r.check_in;
    const co = r.check_out_date ?? r.check_out;
    lines.push(
      [
        String(r.id),
        ref,
        guest,
        email,
        phone,
        ci,
        co,
        room,
        total,
        st,
        pay,
        ota,
      ]
        .map((c) => escCell(String(c)))
        .join(",")
    );
  }
  return lines.join("\n");
}
