import { ApiError } from "@/lib/api";
import type { PayrollOrigin, RunStatus, RunType, WageGroup } from "@/lib/types/payroll";

export const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export function periodLabel(year: number, month: number): string {
  return `${MONTHS[month - 1]} ${year}`;
}

export const RUN_STATUS: Record<
  RunStatus,
  { label: string; variant: "default" | "accent" | "success" | "warning" | "destructive" | "muted" }
> = {
  draft: { label: "Draft", variant: "muted" },
  processing: { label: "Computing", variant: "muted" },
  pending_review: { label: "Computed · not locked", variant: "warning" },
  approved: { label: "Locked", variant: "accent" },
  paid: { label: "Paid", variant: "success" },
  failed: { label: "Failed", variant: "destructive" },
  cancelled: { label: "Cancelled", variant: "muted" },
};

/** Approval is the lock: from then on a run is history, never recomputed or deleted. */
export function isRunLocked(status: RunStatus): boolean {
  return status === "approved" || status === "paid";
}

/** A run that is not locked (and not mid-compute) can be deleted, so the month can run again. */
export function isRunDeletable(status: RunStatus): boolean {
  return ["draft", "pending_review", "failed", "cancelled"].includes(status);
}

/**
 * A run or payslip imported as paid on the previous payroll (factoHR, or a
 * company's own payroll sheets): its figures are the register's, never
 * recomputed, published, paid or posted again.
 */
export function isImported(item: { origin?: PayrollOrigin | null } | null | undefined): boolean {
  return item?.origin === "imported";
}

/** The provider of the input lines that carry an imported register's own differences. */
export const REGISTER_PROVIDER = "factohr_register";

/**
 * The payroll an imported run or payslip was paid on, as the import named it
 * ("factoHR", "ArtBox payroll sheets"), with the phrases the screens use.
 */
export function importSource(system?: string | null) {
  const name = system?.trim() || "factoHR";
  // factoHR is a payroll product; anything else is a company's own spreadsheets.
  const product = name === "factoHR";
  return {
    name,
    /** "as paid on factoHR" / "as paid in the ArtBox payroll sheets" */
    paidOn: product ? `on ${name}` : `in the ${name}`,
    /** "the factoHR salary register" / "the ArtBox payroll sheets" */
    register: product ? `the ${name} salary register` : `the ${name}`,
  };
}

/** What an imported payslip says instead of an income-tax working. */
export function importedTdsNote(system?: string | null): string {
  return `TDS as deducted ${importSource(system).paidOn} (imported). No income-tax working was imported.`;
}

/** "Row 12" / "Rows 12, 13" of a register, as written in the spreadsheet. */
export function registerRowsLabel(rows: readonly number[] | null | undefined): string {
  if (!rows || rows.length === 0) return "";
  return `${rows.length === 1 ? "Row" : "Rows"} ${rows.join(", ")}`;
}

export const RUN_TYPE: Record<RunType, string> = {
  regular: "Regular",
  off_cycle: "Off-cycle",
  arrear: "Arrears",
  full_and_final: "Full & final",
  bonus: "Bonus",
};

export const RULE_TYPE_LABEL: Record<string, string> = {
  pf: "Provident Fund",
  esi: "ESI",
  professional_tax: "Professional Tax",
  tds: "Income tax (TDS)",
  gratuity: "Gratuity",
  bonus: "Statutory bonus",
  labour_welfare_fund: "Labour Welfare Fund",
  tds_non_salary: "TDS on contractors (194C / 194J)",
  wage_deductions: "Deductions ceiling (% of wages)",
  proration: "Pay pro-rating (unpaid days)",
};

/**
 * The standard pay pro-rating payroll applies, with no version of the
 * workspace's own, to periods ending on or after `from`. It mirrors
 * `STANDARD_PRORATION_*` in the backend's `services/payroll/engine.py`.
 */
export const STANDARD_PRORATION = {
  from: "2026-11-01",
  rules: {
    pro_rate_codes: [
      "BONUS",
      "GRATUITY",
      "BONUS_PROVISION",
      "GRATUITY_PROVISION",
      "PF_MANUAL",
      "PF_ER_MANUAL",
      "ESIC_MANUAL",
      "ESIC_ER_MANUAL",
    ],
    rounding: "structure",
  },
} as const;

/**
 * The PF admin and EDLI charges (0.5% + 0.5%) payroll adds to the employer's
 * 12% PF, so employer PF is 13% of PF wages (3,250 at the 25,000 ceiling), for
 * periods ending on or after `from`, unless a PF version sets `key` itself
 * (0 turns it off). It mirrors `STANDARD_PF_CHARGES_*` in the backend's
 * `services/payroll/engine.py`. The PF return files the 12% alone.
 */
export const STANDARD_PF_CHARGES = {
  from: "2026-11-01",
  key: "employer_charges_rate",
  rate: "1",
} as const;

/**
 * A part month's PF ceiling is its share of the full ceiling: 20 of 30 days of
 * ₹25,000 is ₹16,666.67, so PF is ₹2,000 and employer PF ₹2,167, not ₹3,000 and
 * ₹3,250. For periods ending on or after `from`, unless a PF version sets `key`
 * itself (false keeps the full ceiling). It mirrors
 * `STANDARD_PF_CEILING_PRORATION_FROM` in the backend's
 * `services/payroll/standards.py`.
 */
export const STANDARD_PF_CEILING_PRORATION = {
  from: "2026-11-01",
  key: "prorate_wage_ceiling",
} as const;

export const COMPONENT_TYPE_LABEL: Record<string, string> = {
  earning: "Earning",
  deduction: "Deduction",
  employer_contribution: "Employer",
  reimbursement: "Reimbursement",
};

/** The API's own words for a failure, or a plain fallback. */
export function apiMessage(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.detail : fallback;
}

/** "2026-04-30T10:11:12Z" → "30 Apr 2026, 10:11". */
export function formatMoment(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

/** A decimal string that is exactly zero ("0", "0.00", "-0.00"). */
export function isZero(value: string | null | undefined): boolean {
  return !value || /^-?0*(\.0*)?$/.test(value.trim());
}

/** A non-negative decimal amount typed by a person, still as a string. */
export function isAmount(value: string): boolean {
  return /^\d+(\.\d{1,2})?$/.test(value.trim());
}

/** The Salary master's wage groups, each implying its component type. */
export const WAGE_GROUP_LABEL: Record<WageGroup, string> = {
  ctc_input: "CTC wise input",
  statutory_deduction: "Statutory deduction",
  regular_earning: "Regular earning",
  variable_earning: "Variable earning",
  reimbursement: "Reimbursement",
  non_statutory_deduction: "Non-statutory deduction",
  company_contribution: "Company contribution",
  provision: "Provision",
};
