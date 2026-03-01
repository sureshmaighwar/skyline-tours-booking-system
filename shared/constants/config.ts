/**
 * Shared constants for Skyline Tours.
 */

export const API_URLS = {
  auth: {
    login: "/auth/login/",
    register: "/auth/register/",
    me: "/auth/me/",
    passwordReset: "/auth/password-reset/",
    passwordResetConfirm: "/auth/password-reset/confirm/",
  },
  rooms: "/rooms/",
  roomTypes: "/rooms/types/",
  amenities: "/rooms/amenities/",
  availabilityCheck: "/rooms/availability-check/",
  bookings: "/bookings/",
  holds: "/bookings/holds/",
  payments: "/payments/",
  paymentCreate: "/payments/create/",
  paymentWebhook: "/payments/webhook/",
  locks: (roomId: string) => `/locks/${roomId}/`,
  lockUnlock: (roomId: string) => `/locks/${roomId}/unlock/`,
  lockLock: (roomId: string) => `/locks/${roomId}/lock/`,
  lockStatus: (roomId: string) => `/locks/${roomId}/status/`,
  lockAccessLogs: (roomId: string) => `/locks/${roomId}/access-logs/`,
} as const;

export const ERROR_MESSAGES = {
  NETWORK_ERROR: "Network error. Please check your connection.",
  UNAUTHORIZED: "Session expired. Please sign in again.",
  FORBIDDEN: "You don't have permission to perform this action.",
  SERVER_ERROR: "Something went wrong. Please try again later.",
  VALIDATION_ERROR: "Please check your input and try again.",
  NOT_FOUND: "The requested resource was not found.",
} as const;

export const ROLE_CHOICES = [
  { value: "super_admin", label: "Super Admin" },
  { value: "manager", label: "Manager" },
  { value: "receptionist", label: "Receptionist" },
  { value: "maintenance", label: "Maintenance" },
  { value: "customer", label: "Customer" },
] as const;

export const PAYMENT_STATUS_CHOICES = [
  { value: "pending", label: "Pending" },
  { value: "paid", label: "Paid" },
  { value: "refunded", label: "Refunded" },
] as const;

export const BOOKING_STATUS_CHOICES = [
  { value: "confirmed", label: "Confirmed" },
  { value: "cancelled", label: "Cancelled" },
  { value: "completed", label: "Completed" },
] as const;

export const PAYMENT_METHOD_CHOICES = [
  { value: "credit_card", label: "Credit Card" },
  { value: "paypal", label: "PayPal" },
  { value: "cash_on_arrival", label: "Cash on Arrival" },
] as const;
