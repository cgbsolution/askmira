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
 * Payroll setup → what a run pays besides salary. Today one switch: whether
 * approved Expense Genie claims are paid on the payslip. Off, the payslip, the
 * register and the bank file carry salary only and finance pays claims from
 * Expense Genie. An admin changes it; a run computed earlier keeps its claims
 * until it is recomputed.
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
          ? "Approved Expense Genie claims will be paid with salary. Recompute an open run to include them."
          : "Expense Genie claims will not be paid with salary. Recompute an open run to take them out.",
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
      title="Paid with salary"
      description="What a payroll run pays besides the salary itself."
      isLoading={isLoading}
      error={error?.detail}
      onRetry={reload}
      loadingRows={1}
    >
      {data && (
        <div className="flex items-center justify-between gap-4 p-6">
          <div className="grid gap-1">
            <Label htmlFor="pay-expense-genie-claims">Pay approved Expense Genie claims with salary</Label>
            <p className="text-sm text-muted-foreground">
              {data.pay_expense_genie_claims
                ? "On: each run adds approved, unpaid claims to the payslip and the bank transfer, and marks them Paid in Expense Genie when the run is approved."
                : "Off: payslips, the salary register and the bank file carry salary only. Finance pays approved claims from Expense Genie."}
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
