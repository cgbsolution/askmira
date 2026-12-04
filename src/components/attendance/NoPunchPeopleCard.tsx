"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { Loader2, UserCheck, UserPlus } from "lucide-react";
import React, { useEffect, useState } from "react";
import { toast } from "sonner";

import { DataTable } from "@/components/common/data-table/DataTable";
import { DatePicker } from "@/components/common/DatePicker";
import { EmployeePicker, employeeDisplayName } from "@/components/common/EmployeePicker";
import { PersonCell } from "@/components/common/PersonCell";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/context/AuthContext";
import { useApiQuery } from "@/hooks/useApiQuery";
import { del, post } from "@/lib/api";
import type { EmployeeSummary } from "@/lib/types";
import type { PunchExemption, PunchExemptionInput, PunchExemptionList } from "@/lib/types/attendance";
import { formatDay, parseISODate, toISODate } from "@/lib/utils";

import { errorDetail } from "./shared";
import { Field } from "./ShiftsTab";

const REASON_MAX = 160;

/** An ISO date `days` away. */
function addDays(iso: string, days: number): string {
  const date = parseISODate(iso);
  date.setDate(date.getDate() + days);
  return toISODate(date);
}

function laterOf(...dates: (string | null | undefined)[]): string {
  return dates.filter((d): d is string => Boolean(d)).sort().at(-1) ?? "";
}

function stateOf(row: PunchExemption, today: string): { label: string; variant: "success" | "muted" | "outline" } {
  if (row.effective_from > today) return { label: `Starts ${formatDay(row.effective_from, true)}`, variant: "outline" };
  if (row.effective_to !== null && row.effective_to < today) return { label: "Ended", variant: "muted" };
  return { label: "In force", variant: "success" };
}

/**
 * Directors and admins who do not punch in and out. On their working days they
 * are present without a punch: never absent, never emailed the absent report,
 * paid in full. Holidays, week offs and leave apply as for anyone.
 *
 * Tier 1: it decides payable days, so only an admin changes the list.
 */
export function NoPunchPeopleCard() {
  const { data, error, isLoading, reload } = useApiQuery<PunchExemptionList>("/attendance/exemptions");
  const { hasRole } = useAuth();
  const isAdmin = hasRole("admin");
  const [adding, setAdding] = useState(false);
  const [ending, setEnding] = useState<PunchExemption | null>(null);
  const [deleting, setDeleting] = useState<PunchExemption | null>(null);

  const today = data?.today ?? toISODate(new Date());
  const firstOpen = data?.first_open_day ?? null;
  // A row may be deleted only while none of its days is locked.
  const deletable = (row: PunchExemption) => !firstOpen || row.effective_from >= firstOpen;
  const endable = (row: PunchExemption) => row.effective_to === null || row.effective_to >= today;

  const columns: ColumnDef<PunchExemption>[] = [
    {
      accessorKey: "employee_name",
      header: "Person",
      meta: { text: (row) => `${row.employee_name} ${row.employee_code}` },
      cell: ({ row: { original } }) => (
        <PersonCell
          name={original.employee_name}
          subtitle={[original.employee_code, original.designation].filter(Boolean).join(" · ")}
        />
      ),
    },
    {
      accessorKey: "effective_from",
      header: "From",
      meta: { text: (row) => formatDay(row.effective_from, true) },
      cell: ({ row }) => formatDay(row.original.effective_from, true),
    },
    {
      accessorKey: "effective_to",
      header: "Last day",
      meta: { text: (row) => (row.effective_to ? formatDay(row.effective_to, true) : "No end date") },
      cell: ({ row }) =>
        row.original.effective_to ? (
          formatDay(row.original.effective_to, true)
        ) : (
          <span className="text-muted-foreground">No end date</span>
        ),
    },
    {
      id: "state",
      header: "Status",
      meta: { text: (row) => stateOf(row, today).label },
      cell: ({ row }) => {
        const state = stateOf(row.original, today);
        return <Badge variant={state.variant}>{state.label}</Badge>;
      },
    },
    {
      accessorKey: "reason",
      header: "Reason",
      meta: { text: (row) => row.reason ?? "" },
      cell: ({ row }) => row.original.reason ?? <span className="text-muted-foreground">—</span>,
    },
    ...(isAdmin
      ? [
          {
            id: "actions",
            header: () => <span className="sr-only">Actions</span>,
            enableHiding: false,
            meta: { className: "text-right", text: false },
            cell: ({ row }) => (
              <div className="flex justify-end gap-2">
                {endable(row.original) && (
                  <Button variant="outline" size="sm" onClick={() => setEnding(row.original)}>
                    End
                  </Button>
                )}
                {deletable(row.original) && (
                  <Button variant="ghost" size="sm" onClick={() => setDeleting(row.original)}>
                    Delete
                  </Button>
                )}
              </div>
            ),
          } satisfies ColumnDef<PunchExemption>,
        ]
      : []),
  ];

  return (
    <Card tier="tier1" className="pb-0">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <UserCheck className="size-4 text-primary" /> People who don&apos;t punch in and out
        </CardTitle>
        <CardDescription>
          For directors or admins whose attendance is not tracked. On their working days they are
          counted present without a punch: never marked absent, never emailed the absent report,
          and paid in full. Holidays, week offs and leave apply as usual. Only an admin changes
          this list.
        </CardDescription>
        {isAdmin && (
          <CardAction>
            <Button size="sm" onClick={() => setAdding(true)} disabled={!data}>
              <UserPlus /> Add person
            </Button>
          </CardAction>
        )}
      </CardHeader>
      {firstOpen && (
        <CardContent>
          <Alert>
            <AlertDescription>
              Attendance is locked up to {formatDay(addDays(firstOpen, -1), true)}. Locked (paid) days
              never change, so a new entry starts on {formatDay(firstOpen, true)} or later.
            </AlertDescription>
          </Alert>
        </CardContent>
      )}
      <div className="mt-5">
        <DataTable
          bordered={false}
          columns={columns}
          data={data?.rows ?? []}
          getRowId={(row) => row.id}
          noun="people"
          exportName="people-who-do-not-punch"
          searchPlaceholder="Search people"
          isLoading={isLoading}
          loadingRows={2}
          error={error?.detail ?? null}
          onRetry={reload}
          empty={{
            icon: UserCheck,
            title: "Everyone punches in and out",
            description: isAdmin
              ? "Add a director or admin who doesn't punch, so their days aren't marked absent."
              : "Nobody is counted present without punching.",
          }}
        />
      </div>

      <AddDialog
        open={adding}
        list={data ?? null}
        onClose={() => setAdding(false)}
        onSaved={() => {
          setAdding(false);
          reload();
        }}
      />
      <EndDialog
        row={ending}
        list={data ?? null}
        onClose={() => setEnding(null)}
        onSaved={() => {
          setEnding(null);
          reload();
        }}
      />
      <DeleteDialog
        row={deleting}
        onClose={() => setDeleting(null)}
        onSaved={() => {
          setDeleting(null);
          reload();
        }}
      />
    </Card>
  );
}

function AddDialog({
  open,
  list,
  onClose,
  onSaved,
}: {
  open: boolean;
  list: PunchExemptionList | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [employee, setEmployee] = useState<EmployeeSummary | null>(null);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [reason, setReason] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setEmployee(null);
    setFrom(list?.suggested_from ?? "");
    setTo("");
    setReason("");
    setSubmitted(false);
    setServerError(null);
  }, [open, list?.suggested_from]);

  const firstOpen = list?.first_open_day ?? null;
  const errors: Record<string, string> = {};
  if (!employee) errors.employee = "Choose a person.";
  if (!from) errors.from = "A first day is required.";
  else if (firstOpen && from < firstOpen) errors.from = `Attendance is locked before ${formatDay(firstOpen, true)}.`;
  if (to && from && to < from) errors.to = "Cannot be before the first day.";
  const shown = submitted ? errors : {};
  const yesterday = list ? addDays(list.today, -1) : "";

  const save = async () => {
    setSubmitted(true);
    if (isSaving || Object.keys(errors).length > 0 || !employee) return;
    setIsSaving(true);
    setServerError(null);
    try {
      const body: PunchExemptionInput = {
        employee_id: employee.id,
        effective_from: from,
        effective_to: to || null,
        reason: reason.trim() || null,
      };
      await post<PunchExemption>("/attendance/exemptions", body);
      toast.success(
        `${employeeDisplayName(employee)} no longer has to punch. Days from ${formatDay(from, true)} are marked present.`,
      );
      onSaved();
    } catch (caught) {
      setServerError(errorDetail(caught, "Could not add them."));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && !isSaving && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add a person who doesn&apos;t punch</DialogTitle>
          <DialogDescription>
            From the first day, their working days count as present without a punch, and they
            stop getting the absent report email.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4">
          <Field id="no-punch-person" label="Person" error={shown.employee}>
            <EmployeePicker
              id="no-punch-person"
              value={employee}
              onChange={setEmployee}
              excludeId={null}
              invalid={Boolean(shown.employee)}
              disabled={isSaving}
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field id="no-punch-from" label="First day" error={shown.from}>
              <DatePicker
                id="no-punch-from"
                value={from}
                min={firstOpen}
                required
                invalid={Boolean(shown.from)}
                disabled={isSaving}
                onChange={setFrom}
              />
            </Field>
            <Field
              id="no-punch-to"
              label={
                <>
                  Last day <span className="text-muted-foreground">(optional)</span>
                </>
              }
              error={shown.to}
            >
              <DatePicker
                id="no-punch-to"
                value={to}
                min={from || firstOpen}
                invalid={Boolean(shown.to)}
                disabled={isSaving}
                placeholder="No end date"
                onChange={setTo}
              />
            </Field>
          </div>
          <Field
            id="no-punch-reason"
            label={
              <>
                Reason <span className="text-muted-foreground">(optional)</span>
              </>
            }
            hint={`${reason.length}/${REASON_MAX}`}
          >
            <Input
              id="no-punch-reason"
              value={reason}
              maxLength={REASON_MAX}
              placeholder="Director, works at the client site…"
              disabled={isSaving}
              onChange={(event) => setReason(event.target.value)}
            />
          </Field>
          {from && yesterday && from <= yesterday && (!to || to >= from) && (
            <Alert variant="warning">
              <AlertDescription>
                Their days from {formatDay(from, true)} to{" "}
                {formatDay(to && to < yesterday ? to : yesterday, true)} are recomputed now: absent and
                missed-punch days become present.
              </AlertDescription>
            </Alert>
          )}
          {serverError && (
            <Alert variant="destructive">
              <AlertDescription>{serverError}</AlertDescription>
            </Alert>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" disabled={isSaving} onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={isSaving} onClick={() => void save()}>
            {isSaving && <Loader2 className="animate-spin" />} Add
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function EndDialog({
  row,
  list,
  onClose,
  onSaved,
}: {
  row: PunchExemption | null;
  list: PunchExemptionList | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [lastDay, setLastDay] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // The last day can be no earlier than the start, nor inside a locked month.
  const firstOpen = list?.first_open_day ?? null;
  const earliest = row ? laterOf(row.effective_from, firstOpen ? addDays(firstOpen, -1) : null) : "";
  const latest = row?.effective_to ? addDays(row.effective_to, -1) : null;

  useEffect(() => {
    if (!row || !list) return;
    setLastDay(laterOf(earliest, addDays(list.today, -1)));
    setSubmitted(false);
    setServerError(null);
  }, [row, list, earliest]);

  const error = !lastDay
    ? "A last day is required."
    : lastDay < earliest
      ? `Cannot be before ${formatDay(earliest, true)}.`
      : latest && lastDay > latest
        ? `It already ends on ${formatDay(row?.effective_to ?? latest, true)}; choose an earlier day.`
        : null;

  const save = async () => {
    setSubmitted(true);
    if (!row || error || isSaving) return;
    setIsSaving(true);
    setServerError(null);
    try {
      await post<PunchExemption>(`/attendance/exemptions/${row.id}/end`, { effective_to: lastDay });
      toast.success(`${row.employee_name} punches in and out again from ${formatDay(addDays(lastDay, 1), true)}.`);
      onSaved();
    } catch (caught) {
      setServerError(errorDetail(caught, "Could not end it."));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={row !== null} onOpenChange={(next) => !next && !isSaving && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Ask {row?.employee_name ?? "them"} to punch again</DialogTitle>
          <DialogDescription>
            Choose the last day they are counted present without punching. From the day after, their
            days are judged from punches like anyone&apos;s; the days before stay present.
          </DialogDescription>
        </DialogHeader>
        <Field id="no-punch-end" label="Last day without punching" error={submitted ? (error ?? undefined) : undefined}>
          <DatePicker
            id="no-punch-end"
            value={lastDay}
            min={earliest}
            max={latest}
            required
            invalid={submitted && Boolean(error)}
            disabled={isSaving}
            onChange={setLastDay}
          />
        </Field>
        {serverError && (
          <Alert variant="destructive">
            <AlertDescription>{serverError}</AlertDescription>
          </Alert>
        )}
        <DialogFooter>
          <Button variant="outline" disabled={isSaving} onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={isSaving} onClick={() => void save()}>
            {isSaving && <Loader2 className="animate-spin" />} End
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DeleteDialog({
  row,
  onClose,
  onSaved,
}: {
  row: PunchExemption | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [serverError, setServerError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (row) setServerError(null);
  }, [row]);

  const remove = async () => {
    if (!row || isSaving) return;
    setIsSaving(true);
    setServerError(null);
    try {
      await del(`/attendance/exemptions/${row.id}`);
      toast.success(`Deleted. ${row.employee_name}'s days are judged from punches again.`);
      onSaved();
    } catch (caught) {
      setServerError(errorDetail(caught, "Could not delete it."));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={row !== null} onOpenChange={(next) => !next && !isSaving && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Delete this entry?</DialogTitle>
          <DialogDescription>
            {row &&
              `As if ${row.employee_name} had never been added: their days from ${formatDay(row.effective_from, true)} are judged from punches again, so days with no punch become absent. To stop it from a date instead, use End.`}
          </DialogDescription>
        </DialogHeader>
        {serverError && (
          <Alert variant="destructive">
            <AlertDescription>{serverError}</AlertDescription>
          </Alert>
        )}
        <DialogFooter>
          <Button variant="outline" disabled={isSaving} onClick={onClose}>
            Cancel
          </Button>
          <Button variant="destructive" disabled={isSaving} onClick={() => void remove()}>
            {isSaving && <Loader2 className="animate-spin" />} Delete
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
