import { useMemo } from "react";

export const CHECKOUT_TAX_RATE = 0.1;
export const CHECKOUT_SERVICE_FEE_RATE = 0.05;

export interface CheckoutPricingInput {
  pricePerNight: number;
  checkIn: Date | string | null;
  checkOut: Date | string | null;
  cleaningFee?: number;
  serviceFeeFlat?: number;
  minStayNights?: number;
  promoDiscountPercent?: number;
  /** When true, service fee is % of room charges (checkout). When false, use `serviceFeeFlat` only (detail). */
  serviceFeeAsPercent?: boolean;
}

export interface CheckoutPricingResult {
  nights: number;
  roomCharges: number;
  cleaning: number;
  serviceFee: number;
  taxes: number;
  discountAmount: number;
  total: number;
}

function toDate(v: Date | string | null): Date | null {
  if (!v) return null;
  if (v instanceof Date) return v;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v).trim());
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(d.getTime()) ? null : d;
}

export function countNights(
  checkIn: Date | string | null,
  checkOut: Date | string | null,
  minStayNights = 1
): number {
  const a = toDate(checkIn);
  const b = toDate(checkOut);
  if (!a || !b) return 0;
  const diff = Math.ceil((b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24));
  return Math.max(minStayNights, diff);
}

export function useCheckoutPricing(input: CheckoutPricingInput): CheckoutPricingResult {
  const {
    pricePerNight,
    checkIn,
    checkOut,
    cleaningFee = 0,
    serviceFeeFlat = 0,
    minStayNights = 1,
    promoDiscountPercent = 0,
    serviceFeeAsPercent = true,
  } = input;

  return useMemo(() => {
    const nights = countNights(checkIn, checkOut, minStayNights);
    const roomCharges = pricePerNight * nights;
    const cleaning = cleaningFee;
    const serviceFee = serviceFeeAsPercent
      ? Math.round(roomCharges * CHECKOUT_SERVICE_FEE_RATE)
      : serviceFeeFlat;
    const taxable = roomCharges + cleaning + (serviceFeeAsPercent ? serviceFee : serviceFeeFlat);
    const taxes = Math.round(taxable * CHECKOUT_TAX_RATE);
    const discountAmount = Math.round((roomCharges * promoDiscountPercent) / 100);
    const service = serviceFeeAsPercent ? serviceFee : serviceFeeFlat;
    const total = Math.max(0, roomCharges + cleaning + service + taxes - discountAmount);
    return {
      nights,
      roomCharges,
      cleaning,
      serviceFee: service,
      taxes,
      discountAmount,
      total,
    };
  }, [
    pricePerNight,
    checkIn,
    checkOut,
    cleaningFee,
    serviceFeeFlat,
    minStayNights,
    promoDiscountPercent,
    serviceFeeAsPercent,
  ]);
}
