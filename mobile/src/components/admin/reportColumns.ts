/**
 * Available columns per report type for admin report generation.
 * Keys are sent to the backend; labels are shown in the column selector.
 */
export type ReportType = "revenue" | "bookings" | "customers" | "employees" | "occupancy";

export interface ReportColumnDef {
  id: string;
  label: string;
}

export const REVENUE_COLUMNS: ReportColumnDef[] = [
  { id: "date", label: "Date" },
  { id: "room_number", label: "Room Number" },
  { id: "guest_name", label: "Guest Name" },
  { id: "check_in_date", label: "Check-in Date" },
  { id: "check_out_date", label: "Check-out Date" },
  { id: "nights", label: "Nights" },
  { id: "room_charges", label: "Room Charges" },
  { id: "taxes", label: "Taxes" },
  { id: "total_amount", label: "Total Amount" },
  { id: "payment_method", label: "Payment Method" },
  { id: "payment_status", label: "Payment Status" },
];

export const BOOKING_COLUMNS: ReportColumnDef[] = [
  { id: "booking_reference", label: "Booking Reference" },
  { id: "guest_name", label: "Guest Name" },
  { id: "guest_email", label: "Guest Email" },
  { id: "guest_phone", label: "Guest Phone" },
  { id: "room_number", label: "Room Number" },
  { id: "room_type", label: "Room Type" },
  { id: "check_in_date", label: "Check-in Date" },
  { id: "check_out_date", label: "Check-out Date" },
  { id: "guests_count", label: "Guests Count" },
  { id: "total_amount", label: "Total Amount" },
  { id: "booking_status", label: "Booking Status" },
  { id: "payment_status", label: "Payment Status" },
  { id: "created_at", label: "Created At" },
];

export const CUSTOMER_COLUMNS: ReportColumnDef[] = [
  { id: "customer_name", label: "Customer Name" },
  { id: "email", label: "Email" },
  { id: "phone", label: "Phone" },
  { id: "registration_date", label: "Registration Date" },
  { id: "total_bookings", label: "Total Bookings" },
  { id: "total_spent", label: "Total Spent" },
  { id: "last_booking_date", label: "Last Booking Date" },
  { id: "status", label: "Status (Active/Blocked)" },
];

export const EMPLOYEE_COLUMNS: ReportColumnDef[] = [
  { id: "employee_name", label: "Employee Name" },
  { id: "email", label: "Email" },
  { id: "phone", label: "Phone" },
  { id: "role", label: "Role" },
  { id: "department", label: "Department" },
  { id: "hire_date", label: "Hire Date" },
  { id: "status", label: "Status (Active/Inactive)" },
  { id: "last_login", label: "Last Login" },
  { id: "total_tasks_completed", label: "Total Tasks Completed" },
];

export const OCCUPANCY_COLUMNS: ReportColumnDef[] = [
  { id: "date_range", label: "Date Range" },
  { id: "overall_rate", label: "Overall Occupancy %" },
  { id: "room_type", label: "Room Type" },
  { id: "room_nights_booked", label: "Room Nights Booked" },
  { id: "room_nights_available", label: "Room Nights Available" },
];

export function getColumnsForReportType(reportType: ReportType): ReportColumnDef[] {
  switch (reportType) {
    case "revenue":
      return REVENUE_COLUMNS;
    case "bookings":
      return BOOKING_COLUMNS;
    case "customers":
      return CUSTOMER_COLUMNS;
    case "employees":
      return EMPLOYEE_COLUMNS;
    case "occupancy":
      return OCCUPANCY_COLUMNS;
    default:
      return BOOKING_COLUMNS;
  }
}

export const REPORT_TYPES_WITH_COLUMNS: ReportType[] = ["revenue", "bookings", "customers", "employees", "occupancy"];
