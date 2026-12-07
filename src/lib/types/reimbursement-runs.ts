/**
 * Reimbursement runs: the month's claims, paid apart from salary.
 * Mirrors backend/app/schemas/reimbursement_run.py. Money is a string.
 */
import type { InputNotice, InputSource } from "@/lib/types/payroll";

export type ReimbursementRunStatus = "draft" | "pending_review" | "approved" | "paid";

export interface ReimbursementRun {
  id: string;
  legal_entity_id: string;
  legal_entity_name: string | null;
  period_year: number;
  period_month: number;
  status: ReimbursementRunStatus;
  payment_date: string | null;
  employee_count: number;
  item_count: number;
  total_amount: string;
  sources: InputSource[];
  notices: InputNotice[];
  created_at: string;
  created_by_name: string | null;
  collected_at: string | null;
  collected_by_user_id: string | null;
  collected_by_name: string | null;
  approved_at: string | null;
  approved_by_name: string | null;
  paid_at: string | null;
  paid_by_name: string | null;
}

export interface ReimbursementRunInput {
  legal_entity_id: string;
  period_year: number;
  period_month: number;
}

export interface ReimbursementRunLine {
  id: string;
  employee_id: string;
  employee_code: string | null;
  employee_name: string | null;
  provider: string;
  source_label: string;
  code: string;
  name: string;
  amount: string;
  basis: string | null;
  source_type: string;
  source_id: string;
}

export interface ReimbursementRunEmployee {
  employee_id: string;
  employee_code: string | null;
  employee_name: string | null;
  item_count: number;
  total: string;
  bank_name: string | null;
  bank_account: string | null;
  bank_ifsc: string | null;
}

export interface ReimbursementRunDetail {
  run: ReimbursementRun;
  employees: ReimbursementRunEmployee[];
  lines: ReimbursementRunLine[];
}
