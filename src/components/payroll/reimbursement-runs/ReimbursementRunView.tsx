"use client";

import type { ColumnDef } from "@tanstack/react-table";
import {
  ArrowLeft,
  Download,
  IndianRupee,
  Inbox,
  Loader2,
  Lock,
  RefreshCw,
  Trash2,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import React, { useState } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { DataPanel } from "@/components/common/DataPanel";
import { DataTable } from "@/components/common/data-table/DataTable";
import { DatePicker } from "@/components/common/DatePicker";
import { ErrorState } from "@/components/common/ErrorState";
import { FormField } from "@/components/common/FormField";
import { Money } from "@/components/common/Money";
import { PageShell } from "@/components/common/PageShell";
import { apiMessage, formatMoment, periodLabel } from "@/components/payroll/labels";
import { DeleteReimbursementRunDialog } from "@/components/payroll/reimbursement-runs/ReimbursementRunsSection";
import {
  downloadReimbursementSheet,
  isReimbursementRunLocked,
  REIMBURSEMENT_SOURCES_TEXT,
  ReimbursementRunStatusBadge,
} from "@/components/payroll/reimbursement-runs/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/context/AuthContext";
import { useApiQuery } from "@/hooks/useApiQuery";
import { post } from "@/lib/api";
import type { InputSourceStatus } from "@/lib/types/payroll";
import type {
  ReimbursementRun,
  ReimbursementRunDetail,
  ReimbursementRunEmployee,
  ReimbursementRunLine,
} from "@/lib/types/reimbursement-runs";
import { formatDay } from "@/lib/utils";

const SOURCE_STATUS: Record<
  InputSourceStatus,
  { label: string; variant: "success" | "muted" | "warning" | "destructive" }
> = {
  included: { label: "Included", variant: "success" },
  nothing_due: { label: "Nothing due", variant: "muted" },
  not_available: { label: "Not available yet", variant: "warning" },
  blocked: { label: "Held back", variant: "destructive" },
  switched_off: { label: "Switched off", variant: "muted" },
};

function today(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate(),
  ).padStart(2, "0")}`;
}

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-lg font-semibold text-foreground">{children}</p>
    </div>
  );
}

type Step = "approve" | "paid" | "delete" | null;

/** Collect, approve & lock, mark paid, delete: each shown only when the step is possible. */
function RunActions({
  run,
  onChanged,
  onDeleted,
}: {
  run: ReimbursementRun;
  onChanged: () => void;
  onDeleted: () => void;
}) {
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState<Step>(null);
  const [paymentDate, setPaymentDate] = useState(run.payment_date ?? today());
  const period = periodLabel(run.period_year, run.period_month);
  const open = !isReimbursementRunLocked(run.status);
  const collectedByMe = Boolean(user && run.collected_by_user_id === user.id);

  const call = async (path: string, body: unknown, success: string) => {
    try {
      await post<ReimbursementRun>(`/payroll/reimbursement-runs/${run.id}/${path}`, body);
      toast.success(success);
      onChanged();
    } catch (caught) {
      toast.error(apiMessage(caught, "That step could not be completed."));
      throw caught;
    }
  };

  const collect = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await call("collect", undefined, "Claims collected.");
    } catch {
      // Shown as a toast.
    } finally {
      setBusy(false);
    }
  };

  const approveBlocked = collectedByMe
    ? "You collected this run, so someone else approves and locks it."
    : null;

  return (
    <div className="flex flex-wrap items-start justify-end gap-2">
      {run.item_count > 0 && (
        <Button variant="outline" onClick={() => void downloadReimbursementSheet(run.id)}>
          <Download /> Reimbursement sheet
        </Button>
      )}
      {open && (
        <Button
          variant={run.status === "pending_review" ? "outline" : "default"}
          disabled={busy}
          onClick={() => void collect()}
        >
          {busy ? <Loader2 className="animate-spin" /> : <RefreshCw />}
          {run.collected_at ? "Collect again" : "Collect claims"}
        </Button>
      )}
      {run.status === "pending_review" && (
        <Button
          disabled={busy || approveBlocked !== null}
          title={approveBlocked ?? undefined}
          onClick={() => setStep("approve")}
        >
          <Lock /> Approve &amp; lock
        </Button>
      )}
      {run.status === "approved" && (
        <Button variant="outline" onClick={() => setStep("paid")}>
          <IndianRupee /> Mark paid
        </Button>
      )}
      {open && (
        <Button variant="outline" disabled={busy} onClick={() => setStep("delete")}>
          <Trash2 /> Delete run
        </Button>
      )}
      {run.status === "pending_review" && approveBlocked && (
        <p className="w-full text-right text-xs text-muted-foreground">{approveBlocked}</p>
      )}

      <ConfirmDialog
        open={step === "approve"}
        onOpenChange={(next) => !next && setStep(null)}
        title={`Approve and lock the ${period} reimbursement run?`}
        description={
          <>
            {run.employee_count} employee(s), {run.item_count} claim(s),{" "}
            <Money value={run.total_amount} />. Every claim on it is then recorded as paid by this
            run, so no other run or full and final settlement pays it again. A locked run cannot be
            collected again or deleted.
          </>
        }
        confirmLabel="Approve & lock"
        onConfirm={() => call("approve", undefined, "Reimbursement run approved and locked.")}
      />
      <ConfirmDialog
        open={step === "paid"}
        onOpenChange={(next) => !next && setStep(null)}
        title="Mark this reimbursement run paid?"
        description="Record that the money has gone to everyone on it. The run is already locked; this records the payment date."
        confirmLabel="Mark paid"
        onConfirm={() =>
          call("mark-paid", { payment_date: paymentDate || null }, "Reimbursement run marked paid.")
        }
      >
        <FormField
          htmlFor="reimbursement-paid-on"
          label="Payment date"
          optional
          hint={`From 1 ${period} to today. Defaults to today.`}
        >
          <DatePicker
            id="reimbursement-paid-on"
            value={paymentDate}
            onChange={setPaymentDate}
          />
        </FormField>
      </ConfirmDialog>
      <DeleteReimbursementRunDialog
        run={step === "delete" ? run : null}
        onOpenChange={(next) => !next && setStep(null)}
        onDeleted={onDeleted}
      />
    </div>
  );
}

function SourcesPanel({ run }: { run: ReimbursementRun }) {
  return (
    <DataPanel
      title="What each source said"
      description="Recorded when the run was last collected."
      isEmpty={run.sources.length === 0}
      empty={{
        icon: Inbox,
        title: "Not collected yet",
        description: "Press Collect claims to read every approved claim not yet paid.",
      }}
    >
      <ul className="divide-y divide-border">
        {run.sources.map((source) => {
          const meta = SOURCE_STATUS[source.status] ?? SOURCE_STATUS.nothing_due;
          return (
            <li
              key={source.key}
              className="flex flex-wrap items-start justify-between gap-2 px-5 py-3"
            >
              <div className="min-w-0 max-w-2xl">
                <p className="text-sm font-medium text-foreground">{source.label}</p>
                <p className="text-xs text-muted-foreground">{source.message}</p>
              </div>
              <Badge variant={meta.variant}>{meta.label}</Badge>
            </li>
          );
        })}
      </ul>
      {run.notices.length > 0 && (
        <div className="border-t border-border px-5 py-3">
          <p className="mb-1 text-xs font-medium text-foreground">Left out, and why</p>
          <ul className="list-disc space-y-1 pl-4 text-xs text-muted-foreground">
            {run.notices.map((notice, index) => (
              <li key={`${notice.key}-${index}`}>
                {notice.label}: {notice.message}
              </li>
            ))}
          </ul>
        </div>
      )}
    </DataPanel>
  );
}

const peopleColumns: ColumnDef<ReimbursementRunEmployee>[] = [
  {
    accessorKey: "employee_name",
    header: "Employee",
    meta: { text: (row) => `${row.employee_name ?? ""} ${row.employee_code ?? ""}` },
    cell: ({ row }) => (
      <>
        <p className="font-medium text-foreground">{row.original.employee_name ?? "—"}</p>
        <p className="text-xs text-muted-foreground">{row.original.employee_code}</p>
      </>
    ),
  },
  {
    accessorKey: "item_count",
    header: "Claims",
    meta: { className: "text-right tabular-nums" },
  },
  {
    accessorKey: "total",
    header: "Amount",
    meta: { className: "text-right" },
    cell: ({ row }) => <Money value={row.original.total} />,
  },
  {
    accessorKey: "bank_name",
    header: "Bank",
    cell: ({ row }) => row.original.bank_name ?? "—",
  },
  {
    accessorKey: "bank_account",
    header: "Account",
    meta: { cellClassName: "tabular-nums" },
    cell: ({ row }) => row.original.bank_account ?? "No salary account",
  },
  {
    accessorKey: "bank_ifsc",
    header: "IFSC",
    cell: ({ row }) => row.original.bank_ifsc ?? "—",
  },
];

const lineColumns: ColumnDef<ReimbursementRunLine>[] = [
  {
    accessorKey: "employee_name",
    header: "Employee",
    meta: { text: (row) => `${row.employee_name ?? ""} ${row.employee_code ?? ""}` },
    cell: ({ row }) => (
      <>
        <p className="font-medium text-foreground">{row.original.employee_name ?? "—"}</p>
        <p className="text-xs text-muted-foreground">{row.original.employee_code}</p>
      </>
    ),
  },
  {
    accessorKey: "source_label",
    header: "Source",
  },
  {
    accessorKey: "name",
    header: "Claim",
    cell: ({ row }) => (
      <>
        <p className="text-foreground">{row.original.name}</p>
        {row.original.basis && (
          <p className="max-w-xl text-xs text-muted-foreground">{row.original.basis}</p>
        )}
      </>
    ),
  },
  {
    accessorKey: "amount",
    header: "Amount",
    meta: { className: "text-right" },
    cell: ({ row }) => <Money value={row.original.amount} />,
  },
];

/** One reimbursement run: its status, who is paid what, and every claim on it. */
export function ReimbursementRunView({ runId }: { runId: string }) {
  const router = useRouter();
  const { data, error, isLoading, reload } = useApiQuery<ReimbursementRunDetail>(
    `/payroll/reimbursement-runs/${runId}`,
  );
  const back = (
    <Button variant="outline" asChild>
      <Link href="/payroll">
        <ArrowLeft /> All runs
      </Link>
    </Button>
  );

  if (isLoading && !data) {
    return (
      <PageShell title="Reimbursement run">
        <Skeleton className="h-40 w-full" />
      </PageShell>
    );
  }
  if (error || !data) {
    return (
      <PageShell title="Reimbursement run" actions={back}>
        <ErrorState
          message={error?.detail ?? "This reimbursement run could not be found."}
          onRetry={reload}
        />
      </PageShell>
    );
  }

  const { run } = data;
  const period = periodLabel(run.period_year, run.period_month);
  const locked = isReimbursementRunLocked(run.status);

  return (
    <PageShell
      title={`${period} reimbursements`}
      description={`${run.legal_entity_name ?? "Company"} · paid apart from salary: none of it is in the ${period} payroll run, a payslip or the salary register.`}
      actions={back}
    >
      <Card tier="tier1">
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1 pt-2">
              <ReimbursementRunStatusBadge status={run.status} />
            </div>
            <RunActions run={run} onChanged={reload} onDeleted={() => router.push("/payroll")} />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Stat label="Employees">
              <span className="tabular-nums">{run.employee_count}</span>
            </Stat>
            <Stat label="Claims">
              <span className="tabular-nums">{run.item_count}</span>
            </Stat>
            <Stat label="Amount">
              <Money value={run.total_amount} />
            </Stat>
          </div>
          <ul className="grid gap-1 text-xs text-muted-foreground sm:grid-cols-2">
            <li>
              Collected: {formatMoment(run.collected_at)}
              {run.collected_by_name ? ` by ${run.collected_by_name}` : ""}
            </li>
            <li>
              Approved: {formatMoment(run.approved_at)}
              {run.approved_by_name ? ` by ${run.approved_by_name}` : ""}
            </li>
            <li>
              Paid: {formatMoment(run.paid_at)}
              {run.payment_date ? ` · payment date ${formatDay(run.payment_date, true)}` : ""}
            </li>
            <li>Opened: {formatMoment(run.created_at)}{run.created_by_name ? ` by ${run.created_by_name}` : ""}</li>
          </ul>
          <p className="flex items-start gap-2 rounded-md border border-border bg-muted/40 p-3 text-sm text-foreground">
            <Lock className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
            <span>
              {locked
                ? `Locked ${formatMoment(run.approved_at)}${run.approved_by_name ? ` by ${run.approved_by_name}` : ""}. Every claim on it is recorded as paid by this run. Claims approved since are paid in a new run.`
                : `Not locked. Collect again after a claim is approved, changed or settled; nothing is marked paid until somebody other than whoever collected it approves and locks the run. It pays ${REIMBURSEMENT_SOURCES_TEXT}.`}
            </span>
          </p>
        </CardContent>
      </Card>

      <SourcesPanel run={run} />

      <DataTable
        title="Who is paid"
        description="One row per person: what the run pays them back, and the salary account it goes to."
        tier="tier1"
        columns={peopleColumns}
        data={data.employees}
        getRowId={(row) => row.employee_id}
        noun="people"
        // The run's data leaves only through the audited sheet download.
        exportName={false}
        searchPlaceholder="Search by name or code"
        empty={{
          icon: Users,
          title: run.collected_at ? "Nothing is due" : "Not collected yet",
          description: run.collected_at
            ? "No approved claim was waiting to be paid when this run was collected."
            : "Press Collect claims to read every approved claim not yet paid.",
        }}
      />
      <DataTable
        title="Claims"
        description="Every claim on the run, with the record it pays and why this amount."
        tier="tier1"
        columns={lineColumns}
        data={data.lines}
        getRowId={(row) => row.id}
        noun="claims"
        exportName={false}
        searchPlaceholder="Search by name, code or claim"
        empty={{
          icon: Inbox,
          title: "No claims",
          description: "Claims appear here once the run is collected.",
        }}
      />
    </PageShell>
  );
}
