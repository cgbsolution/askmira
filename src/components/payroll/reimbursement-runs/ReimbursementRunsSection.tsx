"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { Download, ExternalLink, MoreHorizontal, ReceiptIndianRupee, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import React, { useMemo, useState } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { DataTable } from "@/components/common/data-table/DataTable";
import { Money } from "@/components/common/Money";
import { apiMessage, periodLabel } from "@/components/payroll/labels";
import { CreateReimbursementRunDialog } from "@/components/payroll/reimbursement-runs/CreateReimbursementRunDialog";
import {
  downloadReimbursementSheet,
  isReimbursementRunLocked,
  REIMBURSEMENT_SOURCES_TEXT,
  REIMBURSEMENT_STATUS,
  ReimbursementRunStatusBadge,
} from "@/components/payroll/reimbursement-runs/shared";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useApiQuery } from "@/hooks/useApiQuery";
import { del } from "@/lib/api";
import type { Page } from "@/lib/types";
import type { ReimbursementRun } from "@/lib/types/reimbursement-runs";

const PAGE_SIZE = 10;

export function runHref(run: Pick<ReimbursementRun, "id">): string {
  return `/payroll/reimbursement-runs/${run.id}`;
}

/** Ask, then delete a reimbursement run that is not locked. */
export function DeleteReimbursementRunDialog({
  run,
  onOpenChange,
  onDeleted,
}: {
  run: ReimbursementRun | null;
  onOpenChange: (open: boolean) => void;
  onDeleted: () => void;
}) {
  const period = run ? periodLabel(run.period_year, run.period_month) : "";
  return (
    <ConfirmDialog
      open={run !== null}
      onOpenChange={onOpenChange}
      destructive
      title={`Delete the ${period} reimbursement run?`}
      description={
        run
          ? `${run.item_count} claim(s) come off it. None of them was marked paid, so each stays due and is collected by the next run you open.`
          : undefined
      }
      confirmLabel="Delete run"
      onConfirm={async () => {
        if (!run) return;
        try {
          await del(`/payroll/reimbursement-runs/${run.id}`);
          toast.success("Reimbursement run deleted.");
          onDeleted();
        } catch (caught) {
          toast.error(apiMessage(caught, "Could not delete the reimbursement run."));
          throw caught;
        }
      }}
    />
  );
}

function RowMenu({
  run,
  onDelete,
}: {
  run: ReimbursementRun;
  onDelete: (run: ReimbursementRun) => void;
}) {
  const period = periodLabel(run.period_year, run.period_month);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={`Actions for the ${period} reimbursement run`}>
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuItem asChild>
          <Link href={runHref(run)}>
            <ExternalLink /> Open run
          </Link>
        </DropdownMenuItem>
        {run.item_count > 0 && (
          <DropdownMenuItem onSelect={() => void downloadReimbursementSheet(run.id)}>
            <Download /> Reimbursement sheet (Excel)
          </DropdownMenuItem>
        )}
        {isReimbursementRunLocked(run.status) ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
              Locked: its claims are recorded as paid by it, so it cannot be deleted.
            </DropdownMenuLabel>
          </>
        ) : (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={() => onDelete(run)}>
              <Trash2 /> Delete run
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const columns = (onDelete: (run: ReimbursementRun) => void): ColumnDef<ReimbursementRun>[] => [
  {
    id: "period",
    header: "Month",
    accessorFn: (run) => run.period_year * 100 + run.period_month,
    meta: { text: (run) => periodLabel(run.period_year, run.period_month) },
    cell: ({ row }) => (
      <Link href={runHref(row.original)} className="font-medium text-foreground hover:underline">
        {periodLabel(row.original.period_year, row.original.period_month)}
      </Link>
    ),
  },
  {
    accessorKey: "legal_entity_name",
    header: "Company",
    cell: ({ row }) => row.original.legal_entity_name ?? "—",
  },
  {
    accessorKey: "status",
    header: "Status",
    meta: {
      text: (run) =>
        run.status === "draft" && run.collected_at
          ? "Draft · nothing due"
          : (REIMBURSEMENT_STATUS[run.status]?.label ?? run.status),
    },
    cell: ({ row }) => (
      <div className="flex flex-wrap items-center gap-1">
        <ReimbursementRunStatusBadge status={row.original.status} />
        {row.original.status === "draft" && row.original.collected_at && (
          <span className="text-xs text-muted-foreground">Nothing due</span>
        )}
        {row.original.status === "draft" && !row.original.collected_at && (
          <span className="text-xs text-muted-foreground">Not collected yet</span>
        )}
      </div>
    ),
  },
  {
    accessorKey: "employee_count",
    header: "Employees",
    meta: { className: "text-right tabular-nums" },
  },
  {
    accessorKey: "item_count",
    header: "Claims",
    meta: { className: "text-right tabular-nums" },
  },
  {
    accessorKey: "total_amount",
    header: "Amount",
    meta: { className: "text-right" },
    cell: ({ row }) => <Money value={row.original.total_amount} />,
  },
  {
    id: "actions",
    header: "Actions",
    enableHiding: false,
    enableSorting: false,
    meta: { className: "w-16 text-right", text: false },
    cell: ({ row }) => (
      <div className="flex justify-end">
        <RowMenu run={row.original} onDelete={onDelete} />
      </div>
    ),
  },
];

/**
 * Reimbursement runs, below the payroll runs: the month's claims are paid on
 * their own, never with salary, so none of them is on a payslip, the salary
 * register or a payroll run's totals.
 */
export function ReimbursementRunsSection() {
  const router = useRouter();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(PAGE_SIZE);
  const [deleting, setDeleting] = useState<ReimbursementRun | null>(null);
  const tableColumns = useMemo(() => columns(setDeleting), []);
  const { data, error, isLoading, reload } = useApiQuery<Page<ReimbursementRun>>(
    `/payroll/reimbursement-runs?page=${page}&page_size=${pageSize}`,
  );

  return (
    <>
      <DeleteReimbursementRunDialog
        run={deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        onDeleted={() => {
          setDeleting(null);
          reload();
        }}
      />
      <DataTable
        title="Reimbursement runs"
        description={`Paid apart from salary: ${REIMBURSEMENT_SOURCES_TEXT}. None of it is in a payroll run, a payslip or the salary register.`}
        tier="tier1"
        columns={tableColumns}
        data={data?.items ?? []}
        noun="reimbursement runs"
        exportName="reimbursement-runs"
        searchPlaceholder={false}
        actions={
          <CreateReimbursementRunDialog onCreated={(run) => router.push(runHref(run))} />
        }
        isLoading={isLoading && !data}
        error={error?.detail}
        onRetry={reload}
        empty={{
          icon: ReceiptIndianRupee,
          title: "No reimbursement runs yet",
          description:
            "Open one for a month and company, collect it, and a second person approves and locks it. Every approved claim not yet paid is collected; nothing is marked paid until the run is locked.",
        }}
        server={{
          page,
          pageSize,
          total: data?.total ?? 0,
          onPageChange: setPage,
          onPageSizeChange: (size) => {
            setPageSize(size);
            setPage(1);
          },
        }}
      />
    </>
  );
}
