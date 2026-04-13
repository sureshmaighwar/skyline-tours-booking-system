/**
 * Payments / ledger — backend routes live under `/transactions/` (axios baseURL already includes `/api`).
 */
import type { TransactionLog } from "@/lib/types";

import {
  transactionsService,
  type CreateLedgerPaymentBody,
  type GetTransactionLogsParams,
  type PaginatedTransactionLogs,
} from "./transactions.service";

export type Transaction = TransactionLog;

export const paymentsService = {
  getTransactions: async (
    filters?: GetTransactionLogsParams & { status?: string }
  ): Promise<PaginatedTransactionLogs> => {
    const { status, ...rest } = filters ?? {};
    return transactionsService.getAll({
      ...rest,
      ...(status != null ? { transaction_status: status } : {}),
    });
  },

  createPayment: (data: CreateLedgerPaymentBody) => transactionsService.createPayment(data),
};
