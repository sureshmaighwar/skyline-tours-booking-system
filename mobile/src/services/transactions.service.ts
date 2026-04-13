/**
 * Transaction logs — `GET /transactions/logs/`, create ledger row — `POST /transactions/create/`.
 */
import { transactionsPath } from "@/constants/apiPaths";
import type { TransactionLog } from "@/lib/types";
import { getErrorMessage, withRetry } from "@/utils/errorHandler";

import { api } from "./api";

export type { TransactionLog };

export interface GetTransactionLogsParams {
  page?: number;
  page_size?: number;
  reservation_id?: number;
  transaction_type?: number;
  /** Backend filter field name */
  transaction_status?: string;
  date_start?: string;
  date_end?: string;
}

export interface PaginatedTransactionLogs {
  results: TransactionLog[];
  count: number;
  next: string | null;
  previous: string | null;
}

type ApiEnvelope<T> = { success?: boolean; data?: T };
type ApiResponseLike<T> = { data?: ApiEnvelope<T> | T };

function unwrap<T>(response: ApiResponseLike<T>): T | undefined {
  const body = response.data as Record<string, unknown> | undefined;
  if (!body) return undefined;
  if (body.success !== undefined && body.data !== undefined) return body.data as T;
  return body as T;
}

function normalizeTransactionLog(row: unknown): TransactionLog {
  const r = row as Record<string, unknown>;
  const tt = r.transaction_type as { type?: string; id?: number } | number | undefined;
  const ts = r.transaction_source as { source?: string; id?: number } | number | null | undefined;
  const typeNum = typeof tt === "number" ? tt : Number(r.transaction_type_id ?? (tt && typeof tt === "object" ? tt.id : undefined) ?? 0);
  let sourceNum: number | null = null;
  if (typeof ts === "number" && ts > 0) sourceNum = ts;
  else if (ts && typeof ts === "object" && ts.id != null) {
    const n = Number(ts.id);
    if (!Number.isNaN(n) && n > 0) sourceNum = n;
  } else if (r.transaction_source_id != null) {
    const n = Number(r.transaction_source_id);
    if (!Number.isNaN(n) && n > 0) sourceNum = n;
  }
  const typeName =
    (typeof tt === "object" && tt && typeof tt.type === "string" ? tt.type : null) ??
    (r.transaction_type_name as string | undefined) ??
    (typeNum > 0 ? String(typeNum) : "");
  const sourceName =
    (typeof ts === "object" && ts && typeof ts.source === "string" ? ts.source : null) ??
    (r.transaction_source_name as string | null) ??
    (sourceNum != null ? String(sourceNum) : null);
  const resId = Number(r.reservation ?? r.reservation_id ?? 0);
  return {
    id: Number(r.id),
    reservation: resId,
    reservation_number: String(r.reservation_number ?? resId),
    transaction_type: typeNum,
    transaction_type_name: typeName,
    transaction_source: sourceNum,
    transaction_source_name: sourceName,
    amount: Number(r.amount ?? 0),
    payment_method: (r.payment_method as string | null) ?? null,
    payment_reference: (r.payment_reference as string | null) ?? null,
    transaction_status: String(r.transaction_status ?? ""),
    creation_date: String(r.creation_date ?? ""),
    created_by: r.created_by != null ? String(r.created_by) : undefined,
  };
}

function mapResults(payload: PaginatedTransactionLogs | TransactionLog[] | undefined): PaginatedTransactionLogs {
  if (!payload) {
    return { results: [], count: 0, next: null, previous: null };
  }
  if (Array.isArray(payload)) {
    const results = payload.map(normalizeTransactionLog);
    return { results, count: results.length, next: null, previous: null };
  }
  const results = (payload.results ?? []).map(normalizeTransactionLog);
  return {
    results,
    count: payload.count ?? results.length,
    next: payload.next ?? null,
    previous: payload.previous ?? null,
  };
}

export interface CreateLedgerPaymentBody {
  reservation_id: number;
  amount: number;
  payment_method?: string;
  transaction_source_id?: number | null;
  payment_reference?: string;
  notes?: string;
}

export const transactionsService = {
  getByReservation: async (reservationId: number): Promise<TransactionLog[]> => {
    const page = await transactionsService.getAll({ reservation_id: reservationId, page_size: 100 });
    return page.results;
  },

  getAll: async (filters: GetTransactionLogsParams = {}): Promise<PaginatedTransactionLogs> => {
    const params: Record<string, string | number | undefined> = {};
    if (filters.page != null) params.page = filters.page;
    if (filters.page_size != null) params.page_size = filters.page_size;
    if (filters.reservation_id != null) params.reservation_id = filters.reservation_id;
    if (filters.transaction_type != null) params.transaction_type = filters.transaction_type;
    if (filters.transaction_status != null) params.transaction_status = filters.transaction_status;
    if (filters.date_start != null) params.date_start = filters.date_start;
    if (filters.date_end != null) params.date_end = filters.date_end;
    try {
      const response = await withRetry(
        () => api.get(transactionsPath("logs/"), { params }),
        { retries: 1 }
      );
      const payload =
        unwrap<PaginatedTransactionLogs | TransactionLog[]>(response) ??
        (response.data as PaginatedTransactionLogs | TransactionLog[]);
      return mapResults(payload);
    } catch (error) {
      throw new Error(getErrorMessage(error));
    }
  },

  createPayment: async (data: CreateLedgerPaymentBody): Promise<TransactionLog> => {
    try {
      const response = await withRetry(() => api.post(transactionsPath("create/"), data), { retries: 1 });
      const raw = unwrap<unknown>(response) ?? response.data;
      return normalizeTransactionLog(raw);
    } catch (error) {
      throw new Error(getErrorMessage(error));
    }
  },
};
