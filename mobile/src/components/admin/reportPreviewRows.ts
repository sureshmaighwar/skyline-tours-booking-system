/**
 * Sample rows for admin Reports "live preview" table (subset of export columns).
 */
import type { AdminReservation } from "@/services/admin.service";
import type { TransactionLog } from "@/lib/types";
import { formatCurrency } from "@/utils/currency";

import type { ReportType } from "./reportColumns";

function dash(v: string | number | null | undefined): string {
  if (v === null || v === undefined || v === "") return "—";
  return String(v);
}

/** Match backend occupancy report: (end − start).days, minimum 1. */
function occupancyDaysBetween(startStr: string, endStr: string): number {
  const start = new Date(`${startStr}T12:00:00`);
  const end = new Date(`${endStr}T12:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 1;
  const d = Math.floor((end.getTime() - start.getTime()) / 86400000);
  return d <= 0 ? 1 : d;
}

function firstInt(s: string | null | undefined): number {
  const m = String(s ?? "").match(/\d+/);
  return m ? parseInt(m[0]!, 10) : 0;
}

/** OTA meta often has adults/children; otherwise default to 1 (backend model guest_count). */
function guestsCountLabel(r: AdminReservation): string {
  const a = firstInt(r.ota_adults);
  const c = firstInt(r.ota_children);
  const n = a + c;
  if (n > 0) return String(n);
  return "1";
}

function reservationToRevenuePreviewRow(r: AdminReservation): Record<string, string> {
  const u = r.user;
  const guestName =
    [u?.first_name, u?.last_name].filter(Boolean).join(" ").trim() ||
    [r.guest_first_name, r.guest_last_name].filter(Boolean).join(" ").trim() ||
    "—";
  const cin = r.check_in_date ?? r.check_in;
  const cout = r.check_out_date ?? r.check_out;
  let nights = "—";
  if (cin && cout) {
    const a = new Date(String(cin)).getTime();
    const b = new Date(String(cout)).getTime();
    const n = Math.round((b - a) / 86400000);
    if (!Number.isNaN(n) && n >= 0) nights = String(n);
  }
  const pay = String(r.payment_status ?? "—");
  return {
    date: String(cin ?? r.confirmation_date ?? "—").slice(0, 10),
    room_number: String(r.room?.room_number ?? "—"),
    guest_name: guestName,
    check_in_date: String(cin ?? "—").slice(0, 10),
    check_out_date: String(cout ?? "—").slice(0, 10),
    nights,
    room_charges: formatCurrency(Number(r.total_payment ?? r.total_price ?? 0)),
    taxes: "—",
    total_amount: formatCurrency(Number(r.total_payment ?? r.total_price ?? 0)),
    payment_method: "—",
    payment_status: pay,
  };
}

export function buildReportPreviewRows(
  reportType: ReportType,
  payload: {
    revenue?: Record<string, unknown> | null;
    occupancy?: Record<string, unknown> | null;
    customers?: Record<string, unknown> | null;
    reservations?: AdminReservation[] | null;
    revenueReservations?: AdminReservation[] | null;
    customerDirectory?: Array<Record<string, unknown>> | null;
    transactions?: TransactionLog[] | null;
  },
  maxRows = 10
): Record<string, string>[] {
  const { revenue, occupancy, customers, reservations, revenueReservations, customerDirectory, transactions } = payload;

  if (reportType === "revenue") {
    if (revenueReservations?.length) {
      return revenueReservations.slice(0, maxRows).map((r) => reservationToRevenuePreviewRow(r));
    }
    if (revenue) {
      const byMonth =
        (revenue.by_month as Array<{ month?: string; revenue?: unknown; count?: number }> | undefined) ?? [];
      if (byMonth.length === 0) {
        return [
          {
            date: `${dash(revenue.start_date as string)} → ${dash(revenue.end_date as string)}`,
            room_number: "—",
            guest_name: "—",
            check_in_date: "—",
            check_out_date: "—",
            nights: dash(String(revenue.booking_count ?? revenue.reservation_count ?? "")),
            room_charges: "—",
            taxes: "—",
            total_amount: formatCurrency(Number(revenue.total_revenue ?? 0)),
            payment_method: "—",
            payment_status: "—",
          },
        ];
      }
      return byMonth.slice(0, maxRows).map((m) => ({
        date: dash(String(m.month ?? "").slice(0, 10)),
        room_number: "—",
        guest_name: "—",
        check_in_date: "—",
        check_out_date: "—",
        nights: String(m.count ?? "—"),
        room_charges: "—",
        taxes: "—",
        total_amount: formatCurrency(Number(m.revenue ?? 0)),
        payment_method: "—",
        payment_status: "—",
      }));
    }
    return [];
  }

  if (reportType === "occupancy" && occupancy) {
    const start = String(occupancy.start_date ?? "");
    const end = String(occupancy.end_date ?? "");
    const overall = String(occupancy.overall_occupancy_rate ?? "");
    const byRt = (occupancy.by_room_type as Array<Record<string, unknown>> | undefined) ?? [];
    const days = occupancyDaysBetween(start, end);
    const totalBooked = byRt.reduce((acc, rt) => acc + Number(rt.room_nights_booked ?? 0), 0);
    const totalCapacity = byRt.reduce((acc, rt) => acc + Number(rt.total_rooms ?? 0) * days, 0);
    const availOverall = totalCapacity > 0 ? Math.max(0, totalCapacity - totalBooked) : 0;

    const rows: Record<string, string>[] = [
      {
        date_range: `${start} → ${end}`,
        overall_rate: `${overall}%`,
        room_type: "All types",
        room_nights_booked: String(totalBooked),
        room_nights_available: totalCapacity > 0 ? String(availOverall) : "—",
      },
    ];
    for (const rt of byRt.slice(0, maxRows - 1)) {
      const tr = Number(rt.total_rooms ?? 0);
      const booked = Number(rt.room_nights_booked ?? 0);
      const avail = Math.max(0, tr * days - booked);
      rows.push({
        date_range: "—",
        overall_rate: dash(String(rt.occupancy_rate ?? "")) + "%",
        room_type: dash(String(rt.room_type_name ?? rt.room_type_code ?? "")),
        room_nights_booked: dash(String(rt.room_nights_booked ?? "")),
        room_nights_available: String(avail),
      });
    }
    return rows;
  }

  if (reportType === "customers" && customers) {
    const top = (customers.top_customers as Array<Record<string, unknown>> | undefined) ?? [];
    const topByUserId = new Map<string, Record<string, unknown>>();
    const topByEmail = new Map<string, Record<string, unknown>>();
    for (const c of top) {
      if (c.user_id != null) topByUserId.set(String(c.user_id), c);
      const em = String(c.email ?? "").toLowerCase();
      if (em) topByEmail.set(em, c);
    }

    if (customerDirectory?.length) {
      return customerDirectory.slice(0, maxRows).map((u) => {
        const uid = String(u.id ?? "");
        const email = String(u.email ?? "");
        const emKey = email.toLowerCase();
        const tc = topByUserId.get(uid) ?? topByEmail.get(emKey);
        const name =
          [u.first_name, u.last_name].filter(Boolean).join(" ").trim() ||
          (email.includes("@") ? email.split("@")[0]!.replace(/\./g, " ") : email) ||
          "—";
        const reg = u.date_joined ? String(u.date_joined).slice(0, 10) : "—";
        const status = u.is_active === false ? "Blocked" : "Active";
        const lastD = tc?.last_booking_date ? String(tc.last_booking_date).slice(0, 10) : "—";
        return {
          customer_name: name,
          email: email || "—",
          phone: dash(String(u.phone ?? "")),
          registration_date: reg,
          total_bookings: dash(String(tc?.booking_count ?? 0)),
          total_spent: formatCurrency(Number(tc?.total_spent ?? 0)),
          last_booking_date: lastD,
          status,
        };
      });
    }

    return top.slice(0, maxRows).map((c) => {
      const email = String(c.email ?? "");
      const nameFromEmail = email.includes("@") ? email.split("@")[0]!.replace(/\./g, " ") : email || "—";
      const lastD = c.last_booking_date ? String(c.last_booking_date).slice(0, 10) : "—";
      return {
        customer_name: nameFromEmail,
        email: email || "—",
        phone: "—",
        registration_date: "—",
        total_bookings: dash(String(c.booking_count ?? "")),
        total_spent: formatCurrency(Number(c.total_spent ?? 0)),
        last_booking_date: lastD,
        status: "—",
      };
    });
  }

  if ((reportType === "reservations" || reportType === "bookings") && reservations?.length) {
    return reservations.slice(0, maxRows).map((r) => {
      const u = r.user;
      const name =
        [u?.first_name, u?.last_name].filter(Boolean).join(" ").trim() ||
        [r.guest_first_name, r.guest_last_name].filter(Boolean).join(" ").trim() ||
        "—";
      const rt = r.room?.room_type;
      const roomTypeLabel =
        rt == null ? "—" : typeof rt === "object" && rt !== null && "type" in rt ? String((rt as { type?: string }).type ?? "") : String(rt);
      return {
        booking_reference: String(r.booking_reference ?? r.reservation_reference ?? r.id),
        guest_name: name,
        guest_email: String(u?.email ?? r.guest_email ?? "—"),
        guest_phone: String(u?.phone ?? r.guest_phone ?? "—"),
        room_number: String(r.room?.room_number ?? "—"),
        room_type: roomTypeLabel,
        check_in_date: String(r.check_in_date ?? r.check_in ?? "—"),
        check_out_date: String(r.check_out_date ?? r.check_out ?? "—"),
        guests_count: guestsCountLabel(r),
        total_amount: formatCurrency(Number(r.total_payment ?? r.total_price ?? 0)),
        booking_status: String(r.reservation_status ?? r.booking_status ?? "—"),
        payment_status: String(r.payment_status ?? "—"),
        created_at: String(r.confirmation_date ?? "—"),
      };
    });
  }

  if (reportType === "transactions" && transactions?.length) {
    return transactions.slice(0, maxRows).map((log) => ({
      id: String(log.id),
      reservation_id: String(log.reservation ?? ""),
      transaction_type: String(log.transaction_type_name ?? log.transaction_type ?? ""),
      transaction_source: String(log.transaction_source_name ?? log.transaction_source ?? ""),
      amount: formatCurrency(log.amount),
      creation_date: String(log.creation_date ?? ""),
      created_by: String(log.created_by ?? "—"),
    }));
  }

  return [];
}
