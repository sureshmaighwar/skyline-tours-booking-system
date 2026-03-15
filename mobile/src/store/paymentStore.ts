/**
 * Payment state for checkout: method, card details, billing, processing, status.
 * resetPayment() clears state (e.g. after success or on back).
 */
import { create } from "zustand";

export type PaymentMethod = "card" | "paypal" | "cash" | "bank";

export interface CardDetails {
  number: string;
  expiry: string;
  cvv: string;
  name: string;
  saveCard: boolean;
}

export interface BillingAddress {
  street: string;
  city: string;
  country: string;
  postalCode: string;
}

export type PaymentStatus = "pending" | "success" | "failed";

export interface PaymentState {
  paymentMethod: PaymentMethod;
  cardDetails: CardDetails;
  billingAddress: BillingAddress;
  isProcessing: boolean;
  paymentStatus: PaymentStatus;
  lastError?: string;
}

export interface PaymentActions {
  setPaymentMethod: (method: PaymentMethod) => void;
  setCardDetails: (d: Partial<CardDetails>) => void;
  setBillingAddress: (a: Partial<BillingAddress>) => void;
  setProcessing: (v: boolean) => void;
  setPaymentStatus: (status: PaymentStatus, error?: string) => void;
  resetPayment: () => void;
}

const initialCard: CardDetails = {
  number: "",
  expiry: "",
  cvv: "",
  name: "",
  saveCard: false,
};

const initialBilling: BillingAddress = {
  street: "",
  city: "",
  country: "",
  postalCode: "",
};

const initialState: PaymentState = {
  paymentMethod: "card",
  cardDetails: initialCard,
  billingAddress: initialBilling,
  isProcessing: false,
  paymentStatus: "pending",
};

export const usePaymentStore = create<PaymentState & PaymentActions>((set) => ({
  ...initialState,
  setPaymentMethod: (paymentMethod) => set({ paymentMethod }),
  setCardDetails: (d) =>
    set((s) => ({ cardDetails: { ...s.cardDetails, ...d } })),
  setBillingAddress: (a) =>
    set((s) => ({ billingAddress: { ...s.billingAddress, ...a } })),
  setProcessing: (isProcessing) => set({ isProcessing }),
  setPaymentStatus: (paymentStatus, lastError) =>
    set({ paymentStatus, lastError, isProcessing: false }),
  resetPayment: () =>
    set({
      ...initialState,
      cardDetails: initialCard,
      billingAddress: initialBilling,
    }),
}));
