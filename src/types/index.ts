export interface Customer {
  id: string;
  name: string;
  phone: string;
  createdAt: string;
  updatedAt?: string;
  balance?: number; // Calculated field
  synced: number;
}

export type TransactionType = 'debt' | 'payment';

export interface Transaction {
  id: string;
  customerId: string;
  type: TransactionType;
  amount: number;
  description: string;
  createdAt: string;
  synced: number; // 0 for false, 1 for true (SQLite compatibility)
}

export interface DashboardSummary {
  totalCustomers: number;
  totalDebt: number;
  totalPayments: number;
  netBalance: number;
}
