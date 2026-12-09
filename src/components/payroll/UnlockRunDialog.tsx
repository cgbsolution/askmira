"use client";

import React, { useState } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { FormField } from "@/components/common/FormField";
import { Money } from "@/components/common/Money";
import { apiMessage, periodLabel } from "@/components/payroll/labels";
import { Textarea } from "@/components/ui/textarea";
import { post } from "@/lib/api";
import type { PayrollRun } from "@/lib/types/payroll";

/** The API refuses a shorter reason. */
const MIN_REASON = 3;
const MAX_REASON = 1000;

/**
 * Reopen a locked run so it can be fixed and recomputed. Admins only. The API
 * asks for the password again and refuses once payslips, money, the books or a
 * return have gone out on the run's figures; its refusal is shown as it says it.
 */
export function UnlockRunDialog({
  run,
  open,
  onOpenChange,
  onUnlocked,
}: {
  run: PayrollRun;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUnlocked: (run: PayrollRun) => void;
}) {
  const [reason, setReason] = useState("");
  const period = periodLabel(run.period_year, run.period_month);
  const clean = reason.trim();

  const close = (next: boolean) => {
    if (!next) setReason("");
    onOpenChange(next);
  };

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={close}
      title={`Unlock ${period} payroll?`}
      description={
        <>
          It goes back to &ldquo;Computed · not locked&rdquo;, {run.employee_count} employee(s), net
          pay <Money value={run.total_net} />. You can then add a missing salary, correct
          attendance, recompute or delete it. Every loan EMI, adjustment, arrear, bonus and
          overtime this run had marked as paid is due again until it is locked again. Payslips
          cannot be published, and the run cannot be marked paid, until it is approved and locked
          again by someone other than whoever recomputes it.
        </>
      }
      confirmLabel="Unlock run"
      cancelLabel="Keep locked"
      confirmDisabled={clean.length < MIN_REASON}
      onConfirm={async () => {
        try {
          const updated = await post<PayrollRun>(`/payroll/runs/${run.id}/unlock`, {
            reason: clean,
          });
          toast.success(`${period} payroll is unlocked. Recompute it, then approve and lock it again.`);
          setReason("");
          onUnlocked(updated);
        } catch (caught) {
          toast.error(apiMessage(caught, "The run could not be unlocked."));
          throw caught;
        }
      }}
    >
      <FormField
        htmlFor="unlock-reason"
        label="Why it is being unlocked"
        required
        hint="Saved on the run and in the audit log."
      >
        <Textarea
          id="unlock-reason"
          rows={3}
          maxLength={MAX_REASON}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder="e.g. 27 people had no salary when it was computed; salaries added, recomputing"
        />
      </FormField>
    </ConfirmDialog>
  );
}
