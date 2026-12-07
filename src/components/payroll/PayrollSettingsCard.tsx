"use client";

import React, { useState } from "react";
import { toast } from "sonner";

import { DataPanel } from "@/components/common/DataPanel";
import { apiMessage } from "@/components/payroll/labels";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/context/AuthContext";
import { useApiQuery } from "@/hooks/useApiQuery";
import { put } from "@/lib/api";
import { ADMIN } from "@/lib/access";
import type { PayrollSettings } from "@/lib/types/payroll";

/**
 * Payroll setup → what the reimbursement runs pay. Today one switch: whether
 * approved Expense Genie claims are paid in AskMiraa's reimbursement runs. Off,
 * finance pays them from Expense Genie. Claims are never paid with salary
 * either way. An admin changes it; an open run picks it up when it is
 * collected again.
 */
export function PayrollSettingsCard() {
  const { data, error, isLoading, reload } = useApiQuery<PayrollSettings>("/payroll/settings");
  const { hasRole } = useAuth();
  const canChange = hasRole(...ADMIN);
  const [saving, setSaving] = useState(false);

  const change = async (next: boolean) => {
    if (saving) return;
    setSaving(true);
    try {
      await put<PayrollSettings>("/payroll/settings", { pay_expense_genie_claims: next });
      toast.success(
        next
          ? "Approved Expense Genie claims will be paid in reimbursement runs. Collect an open run again to include them."
          : "Expense Genie claims will not be paid in AskMiraa. Collect an open reimbursement run again to take them out.",
      );
      reload();
    } catch (caught) {
      toast.error(apiMessage(caught, "Could not change this setting."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <DataPanel
      title="Paid in reimbursement runs"
      description="Claims are paid apart from salary, in the month's reimbursement run below the payroll runs."
      isLoading={isLoading}
      error={error?.detail}
      onRetry={reload}
      loadingRows={1}
    >
      {data && (
        <div className="flex items-center justify-between gap-4 p-6">
          <div className="grid gap-1">
            <Label htmlFor="pay-expense-genie-claims">Pay approved Expense Genie claims in reimbursement runs</Label>
            <p className="text-sm text-muted-foreground">
              {data.pay_expense_genie_claims
                ? "On: each reimbursement run collects approved, unpaid claims and marks them Paid in Expense Genie when the run is approved and locked."
                : "Off: reimbursement runs leave Expense Genie claims out. Finance pays them from Expense Genie."}
              {!canChange && " Only an admin can change this."}
            </p>
          </div>
          <Switch
            id="pay-expense-genie-claims"
            checked={data.pay_expense_genie_claims}
            disabled={!canChange || saving}
            onCheckedChange={(checked) => void change(checked)}
          />
        </div>
      )}
    </DataPanel>
  );
}
