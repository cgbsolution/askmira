"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { Check, CheckCircle2, Loader2 } from "lucide-react";
import React, { useState } from "react";
import { toast } from "sonner";

import { DataTable } from "@/components/common/data-table/DataTable";
import { FormField } from "@/components/common/FormField";
import { Money } from "@/components/common/Money";
import { apiMessage, formatMoment, isZero } from "@/components/payroll/labels";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { post } from "@/lib/api";
import type { PayrollRun, VarianceFlag } from "@/lib/types/payroll";
import { formatDays } from "@/lib/utils";

/**
 * Net pay that moved beyond the threshold since last month, and payslips whose
 * deductions pass the legal ceiling on their own. Each needs a person to say
 * why it is right before the run can be approved.
 */
export function VariancePanel({
  run,
  onChanged,
}: {
  run: PayrollRun;
  onChanged: (run: PayrollRun) => void;
}) {
  // One flag from its row, or the ticked ones from the bulk bar.
  const [picked, setPicked] = useState<{
    flags: VarianceFlag[];
    clear?: () => void;
  } | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const editable = run.status === "pending_review";
  const pendingCount = run.variance_flags.filter(
    (flag) => !flag.acknowledged,
  ).length;
  const target = picked?.flags.length === 1 ? picked.flags[0] : null;

  const open = (flags: VarianceFlag[], clear?: () => void) => {
    setError(null);
    setPicked({ flags, clear });
  };
  const close = () => {
    if (saving) return;
    setPicked(null);
    setError(null);
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!picked || saving) return;
    if (note.trim().length < 3)
      return setError("Say why this payslip is correct.");
    setSaving(true);
    setError(null);
    try {
      const updated =
        picked.flags.length === 1
          ? await post<PayrollRun>(
              `/payroll/runs/${run.id}/variances/${picked.flags[0].employee_id}/acknowledge`,
              { note: note.trim() },
            )
          : await post<PayrollRun>(
              `/payroll/runs/${run.id}/variances/acknowledge`,
              {
                employee_ids: picked.flags.map((flag) => flag.employee_id),
                note: note.trim(),
              },
            );
      toast.success(
        picked.flags.length === 1
          ? "Variance acknowledged."
          : `${picked.flags.length} variances acknowledged.`,
      );
      picked.clear?.();
      setPicked(null);
      setNote("");
      onChanged(updated);
    } catch (caught) {
      setError(apiMessage(caught, "Could not record the acknowledgement."));
    } finally {
      setSaving(false);
    }
  };

  const columns: ColumnDef<VarianceFlag>[] = [
    {
      id: "employee",
      header: "Employee",
      accessorFn: (flag) => flag.employee_name ?? flag.employee_code,
      meta: {
        text: (flag) =>
          `${flag.employee_name ?? flag.employee_code} ${flag.employee_code}`,
      },
      cell: ({ row }) => {
        const flag = row.original;
        return (
          <>
            <p className="font-medium text-foreground">
              {flag.employee_name ?? flag.employee_code}
            </p>
            <p className="text-xs text-muted-foreground">
              {flag.employee_code}
            </p>
            {!isZero(flag.not_employed_days) && (
              <Badge variant="muted" className="mt-1">
                Not employed: {formatDays(flag.not_employed_days)} days
              </Badge>
            )}
            {flag.deduction_ceiling && (
              <Badge variant="warning" className="mt-1">
                Deductions {flag.deduction_ceiling.share_percent}% of wages,
                ceiling {flag.deduction_ceiling.ceiling_percent}%
              </Badge>
            )}
          </>
        );
      },
    },
    {
      accessorKey: "previous_net",
      header: "Last month",
      meta: { className: "text-right" },
      cell: ({ row }) =>
        row.original.previous_net === null ? (
          "—"
        ) : (
          <Money value={row.original.previous_net} />
        ),
    },
    {
      accessorKey: "current_net",
      header: "This month",
      meta: { className: "text-right" },
      cell: ({ row }) => <Money value={row.original.current_net} />,
    },
    {
      accessorKey: "change_percent",
      header: "Change",
      meta: {
        className: "text-right",
        cellClassName: "tabular-nums",
        text: (flag) =>
          flag.change_percent === null ? null : `${flag.change_percent}%`,
      },
      cell: ({ row }) =>
        row.original.change_percent === null
          ? "—"
          : `${row.original.change_percent}%`,
    },
    {
      id: "acknowledgement",
      header: "Acknowledgement",
      accessorFn: (flag) =>
        flag.acknowledged ? "Acknowledged" : "Not acknowledged",
      meta: {
        cellClassName: "max-w-sm whitespace-normal",
        text: (flag) =>
          flag.acknowledged
            ? `Acknowledged: “${flag.note}” — ${flag.acknowledged_by_name ?? "someone"}, ${formatMoment(flag.acknowledged_at)}`
            : "Not acknowledged",
      },
      cell: ({ row }) => {
        const flag = row.original;
        return flag.acknowledged ? (
          <div className="text-sm">
            <Badge variant="success">Acknowledged</Badge>
            <p className="mt-1 text-muted-foreground">
              “{flag.note}” — {flag.acknowledged_by_name ?? "someone"},{" "}
              {formatMoment(flag.acknowledged_at)}
            </p>
          </div>
        ) : editable ? (
          <Button size="sm" variant="outline" onClick={() => open([flag])}>
            Acknowledge
          </Button>
        ) : (
          <Badge variant="warning">Not acknowledged</Badge>
        );
      },
    },
  ];

  return (
    <>
      <DataTable
        title="Variances"
        description="Net pay that moved more than the review threshold against last month, and deductions above the legal ceiling."
        columns={columns}
        data={run.variance_flags}
        getRowId={(flag) => flag.employee_id}
        noun="variances"
        exportName={`payroll-variances-${run.period_year}-${String(run.period_month).padStart(2, "0")}`}
        searchPlaceholder="Search by name or code"
        keepBulkBar={editable && pendingCount > 0}
        bulkActions={
          editable && pendingCount > 0
            ? (selected, clear) => {
                // Ones already explained keep their own note.
                const pending = selected.filter((flag) => !flag.acknowledged);
                const label =
                  pending.length === 0
                    ? "Acknowledge"
                    : pending.length === pendingCount && pendingCount > 1
                      ? `Acknowledge all ${pending.length}`
                      : `Acknowledge ${pending.length}`;
                return (
                  <Button
                    size="sm"
                    disabled={pending.length === 0 || saving}
                    onClick={() => open(pending, clear)}
                  >
                    <Check /> {label}
                  </Button>
                );
              }
            : undefined
        }
        empty={{
          icon: CheckCircle2,
          title: "No variances",
          description:
            "Nobody's net pay moved beyond the threshold or past the deductions ceiling, or there is no prior month to compare.",
        }}
      />

      <Dialog
        open={picked !== null}
        onOpenChange={(isOpen) => !isOpen && close()}
      >
        <DialogContent className="sm:max-w-md">
          <form onSubmit={(event) => void submit(event)} className="grid gap-4">
            <DialogHeader>
              <DialogTitle>
                {picked && picked.flags.length > 1
                  ? `Acknowledge ${picked.flags.length} variances`
                  : "Acknowledge a variance"}
              </DialogTitle>
              {picked && picked.flags.length > 1 ? (
                <DialogDescription>
                  {bulkNames(picked.flags)}. The same note is kept with each
                  payslip, with your name and the time, so read the figures
                  before you acknowledge them together.
                </DialogDescription>
              ) : (
                <DialogDescription>
                  {target?.employee_name ?? target?.employee_code}:{" "}
                  {target?.change_percent !== null &&
                  target?.change_percent !== undefined ? (
                    <>
                      net pay moved {target.change_percent}%, from{" "}
                      <Money value={target.previous_net} /> to{" "}
                      <Money value={target.current_net} />.{" "}
                    </>
                  ) : null}
                  {target?.deduction_ceiling ? (
                    <>
                      Deductions of{" "}
                      <Money value={target.deduction_ceiling.deductions} /> are{" "}
                      {target.deduction_ceiling.share_percent}% of wages, above
                      the {target.deduction_ceiling.ceiling_percent}% legal
                      ceiling; recoveries that could wait have already been held
                      back.{" "}
                    </>
                  ) : null}
                  Your note is kept with the run.
                </DialogDescription>
              )}
            </DialogHeader>
            <FormField
              htmlFor="variance-note"
              label="Why this is right"
              error={error}
            >
              <Textarea
                id="variance-note"
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="Promotion effective this month"
                maxLength={1000}
              />
            </FormField>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={saving}
                onClick={close}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="animate-spin" />}
                {picked && picked.flags.length > 1
                  ? `Acknowledge ${picked.flags.length}`
                  : "Acknowledge"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** "Roja Poojari, Vidya Bhat, Maganti Sivani and 41 others". */
function bulkNames(flags: VarianceFlag[]): string {
  const names = flags.map((flag) => flag.employee_name ?? flag.employee_code);
  if (names.length <= 3) return names.join(", ");
  return `${names.slice(0, 3).join(", ")} and ${names.length - 3} others`;
}
