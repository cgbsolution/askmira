"use client";

import { Lock } from "lucide-react";
import React from "react";
import { toast } from "sonner";

import { apiMessage } from "@/components/payroll/labels";
import { Badge } from "@/components/ui/badge";
import { downloadFile } from "@/lib/api";
import type { ReimbursementRunStatus } from "@/lib/types/reimbursement-runs";

export const REIMBURSEMENT_STATUS: Record<
  ReimbursementRunStatus,
  { label: string; variant: "accent" | "success" | "warning" | "muted" }
> = {
  draft: { label: "Draft", variant: "muted" },
  pending_review: { label: "Collected · not locked", variant: "warning" },
  approved: { label: "Locked", variant: "accent" },
  paid: { label: "Paid", variant: "success" },
};

/** Approval is the lock: from then on the run's claims are recorded as paid by it. */
export function isReimbursementRunLocked(status: ReimbursementRunStatus): boolean {
  return status === "approved" || status === "paid";
}

export function ReimbursementRunStatusBadge({ status }: { status: ReimbursementRunStatus }) {
  const meta = REIMBURSEMENT_STATUS[status] ?? { label: status, variant: "muted" as const };
  return (
    <Badge variant={meta.variant}>
      {isReimbursementRunLocked(status) && <Lock aria-label="Locked" />}
      {meta.label}
    </Badge>
  );
}

/** The run's Excel sheet: who is paid what, with their salary account, and every claim. */
export async function downloadReimbursementSheet(runId: string): Promise<void> {
  try {
    await downloadFile(
      `/payroll/reimbursement-runs/${runId}/sheet.xlsx`,
      "reimbursements.xlsx",
    );
  } catch (caught) {
    toast.error(apiMessage(caught, "Could not download the reimbursement sheet."));
  }
}

/** What the run pays, in one line for the screens that explain it. */
export const REIMBURSEMENT_SOURCES_TEXT =
  "verified salary-reimbursement bills (fuel, phone, medical), approved expense claims, approved Expense Genie claims and travel advance balances";
