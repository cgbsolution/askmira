"use client";

import { AlertTriangle, Loader2, Lock } from "lucide-react";
import React, { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { FormField } from "@/components/common/FormField";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useApiQuery } from "@/hooks/useApiQuery";
import { ApiError, post } from "@/lib/api";
import type { LeaveBalance, LeavePreview, LeaveRequest, LeaveRequestInput, LeaveType } from "@/lib/types";
import { formatDay, formatDays, pluralDays, toISODate } from "@/lib/utils";

type Part = "full" | "first_half" | "second_half";

const PART_LABELS: Record<Part, string> = {
  full: "Full day",
  first_half: "First half (morning)",
  second_half: "Second half (afternoon)",
};

const DEFAULT_REASON = "Leave marked by HR";

/**
 * HR marks one day as leave from the attendance day panel.
 *
 * Applied and approved at once, like HR's Full day / Half day / Absent marks:
 * the days come out of the person's balance and nobody is asked. The same
 * rules as a request still hold (a balance, a working day, no other leave on
 * it), so the preview shows what it takes, or why it cannot be marked, before
 * HR confirms.
 */
export function MarkLeaveDialog({
  open,
  onOpenChange,
  date,
  employeeId,
  employeeName,
  isLocked,
  onMarked,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The day, YYYY-MM-DD. */
  date: string;
  /** Whose day; omitted for the signed-in person's own. */
  employeeId?: string;
  employeeName?: string;
  isLocked: boolean;
  onMarked: () => void;
}) {
  const [leaveTypeId, setLeaveTypeId] = useState("");
  const [part, setPart] = useState<Part>("full");
  const [reason, setReason] = useState(DEFAULT_REASON);
  const [preview, setPreview] = useState<LeavePreview | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const types = useApiQuery<LeaveType[]>(open ? "/leave/types" : null);
  const year = date.slice(0, 4);
  const balancesQuery = useApiQuery<LeaveBalance[]>(
    open && date
      ? `/leave/balances?year=${year}${employeeId ? `&employee_id=${encodeURIComponent(employeeId)}` : ""}`
      : null,
  );
  const balances = balancesQuery.isLoading || balancesQuery.error ? null : balancesQuery.data;

  // Leave only: Holiday and Week off are days off of their own, not leave.
  const leaveTypes = useMemo(
    () => (types.data ?? []).filter((type) => type.is_active && !type.marks_day_as),
    [types.data],
  );
  const left = useMemo(() => {
    const byType = new Map<string, string>();
    for (const row of balances ?? []) byType.set(row.leave_type_id, row.available_after_pending);
    return byType;
  }, [balances]);
  const hasDays = (typeId: string) => Number(left.get(typeId) ?? "0") > 0;
  // Types with days first, then the rest (shown, but cannot be picked).
  const choices = useMemo(
    () => [...leaveTypes].sort((a, b) => Number(hasDays(b.id)) - Number(hasDays(a.id))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [leaveTypes, left],
  );
  const leaveType = leaveTypes.find((type) => type.id === leaveTypeId);
  const nothingLeft = balances !== null && leaveTypes.length > 0 && !leaveTypes.some((t) => hasDays(t.id));

  useEffect(() => {
    if (!open) return;
    setLeaveTypeId("");
    setPart("full");
    setReason(DEFAULT_REASON);
    setPreview(null);
    setPreviewError(null);
  }, [open, date]);

  // One type with days, as at CGB: picked already, so marking is one click.
  useEffect(() => {
    if (!open || leaveTypeId || balances === null) return;
    const usable = leaveTypes.filter((type) => hasDays(type.id));
    if (usable.length === 1) setLeaveTypeId(usable[0].id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, balances, leaveTypes, leaveTypeId]);

  useEffect(() => {
    if (leaveType && !leaveType.allows_half_day && part !== "full") setPart("full");
  }, [leaveType, part]);

  const reasonOk = reason.trim().length >= 3;
  const input: LeaveRequestInput | null = leaveTypeId
    ? {
        leave_type_id: leaveTypeId,
        start_date: date,
        end_date: date,
        is_half_day: part !== "full",
        half_day_session: part === "full" ? null : part,
        reason: reason.trim() || null,
        employee_id: employeeId ?? null,
      }
    : null;
  // The reason does not change what it takes, so it does not ask again.
  const previewKey = input ? `${leaveTypeId}|${date}|${part}|${employeeId ?? ""}` : "";

  useEffect(() => {
    if (!open || !input) {
      setPreview(null);
      setPreviewError(null);
      return;
    }
    let cancelled = false;
    setIsPreviewing(true);
    const timer = setTimeout(() => {
      post<LeavePreview>("/leave/requests/mark/preview", input)
        .then((result) => {
          if (cancelled) return;
          setPreview(result);
          setPreviewError(null);
        })
        .catch((error) => {
          if (cancelled) return;
          setPreview(null);
          setPreviewError(error instanceof ApiError ? error.detail : "Could not check this day.");
        })
        .finally(() => {
          if (!cancelled) setIsPreviewing(false);
        });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, previewKey]);

  const submit = async () => {
    if (!input || !reasonOk || isSubmitting) return;
    setIsSubmitting(true);
    try {
      const marked = await post<LeaveRequest>("/leave/requests/mark", input);
      toast.success(
        `${formatDay(date, true)} marked as ${marked.leave_type_name.toLowerCase()}` +
          (marked.is_half_day ? " (half day)" : ""),
        { description: `${pluralDays(marked.total_days)} taken from the balance.` },
      );
      onMarked();
      onOpenChange(false);
    } catch (error) {
      setPreviewError(error instanceof ApiError ? error.detail : "The leave could not be marked.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const loadError = types.error ?? balancesQuery.error;

  return (
    <Dialog open={open} onOpenChange={(next) => !isSubmitting && onOpenChange(next)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            Mark leave{employeeName ? ` · ${employeeName}` : ""}
          </DialogTitle>
          <DialogDescription>
            {formatDay(date, true)}. Approved at once and taken from the leave balance; nobody else
            is asked.
            {date <= toISODate(new Date()) ? " A correction waiting for this day is closed." : ""}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4">
          {isLocked && (
            <Alert variant="warning">
              <Lock />
              <AlertDescription>
                This period is locked for payroll. Unlock it in Attendance → Periods, with a reason,
                before marking leave in it.
              </AlertDescription>
            </Alert>
          )}

          {loadError ? (
            <Alert variant="destructive">
              <AlertDescription className="flex flex-wrap items-center gap-2">
                {loadError.detail}
                <Button
                  variant="link"
                  size="sm"
                  className="h-auto p-0"
                  onClick={() => {
                    types.reload();
                    balancesQuery.reload();
                  }}
                >
                  Try again
                </Button>
              </AlertDescription>
            </Alert>
          ) : nothingLeft ? (
            <Alert variant="destructive">
              <AlertTriangle />
              <AlertDescription>
                {employeeName ?? "This person"} has no leave balance for {year}, so leave cannot be
                marked. Credit days under Leave → Balances (Adjust balance) first, or mark the day
                Absent.
              </AlertDescription>
            </Alert>
          ) : null}

          <FormField htmlFor="mark-leave-type" label="Leave type">
            <Select
              value={leaveTypeId}
              onValueChange={setLeaveTypeId}
              disabled={balances === null || leaveTypes.length === 0 || nothingLeft}
            >
              <SelectTrigger id="mark-leave-type" className="w-full">
                <SelectValue
                  placeholder={
                    balances === null
                      ? "Checking the balance…"
                      : leaveTypes.length === 0
                        ? "No leave types set up"
                        : nothingLeft
                          ? "No leave balance"
                          : "Choose a leave type"
                  }
                />
              </SelectTrigger>
              <SelectContent>
                {choices.map((type) => (
                  <SelectItem key={type.id} value={type.id} disabled={!hasDays(type.id)}>
                    {type.name}
                    {!type.is_paid && " (unpaid)"}
                    <span className="text-muted-foreground tabular-nums">
                      {" · "}
                      {hasDays(type.id) ? `${formatDays(left.get(type.id))} available` : "no balance"}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>

          <FormField
            htmlFor="mark-leave-part"
            label="Part of the day"
            hint={leaveType && !leaveType.allows_half_day ? `${leaveType.name} is taken in full days only.` : undefined}
          >
            <Select
              value={part}
              onValueChange={(value) => setPart(value as Part)}
              disabled={!leaveType?.allows_half_day}
            >
              <SelectTrigger id="mark-leave-part" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(PART_LABELS) as Part[]).map((option) => (
                  <SelectItem key={option} value={option}>
                    {PART_LABELS[option]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>

          <FormField
            htmlFor="mark-leave-reason"
            label="Reason"
            error={reasonOk ? undefined : "Give a reason of at least 3 characters."}
          >
            <Textarea
              id="mark-leave-reason"
              rows={2}
              maxLength={1000}
              value={reason}
              aria-invalid={!reasonOk || undefined}
              onChange={(event) => setReason(event.target.value)}
            />
          </FormField>

          {input && previewError ? (
            <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-sm text-destructive">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              <span>{previewError}</span>
            </div>
          ) : input && preview ? (
            <div className="space-y-2">
              <div className="rounded-md border border-border bg-muted/50 px-3 py-2.5 text-sm">
                Takes <span className="font-semibold tabular-nums">{pluralDays(preview.total_days)}</span>
                {preview.available_before !== null && preview.available_after !== null && (
                  <span className="text-muted-foreground tabular-nums">
                    {" "}
                    · {formatDays(preview.available_before)} available →{" "}
                    <span className="font-semibold text-foreground">{formatDays(preview.available_after)}</span>{" "}
                    left
                  </span>
                )}
                {isPreviewing && <Loader2 className="ml-2 inline size-3.5 animate-spin" />}
              </div>
              {preview.problems.length > 0 && (
                <ul className="space-y-1 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-sm text-destructive">
                  {preview.problems.map((problem) => (
                    <li key={problem} className="flex items-start gap-2">
                      <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                      {problem}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : input ? (
            <div className="flex items-center gap-2 rounded-md bg-muted px-3 py-2.5 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Checking the balance…
            </div>
          ) : null}
        </div>

        <DialogFooter>
          <Button variant="outline" disabled={isSubmitting} onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            onClick={() => void submit()}
            disabled={!preview?.allowed || isPreviewing || isSubmitting || !reasonOk || isLocked}
          >
            {isSubmitting && <Loader2 className="animate-spin" />}
            Mark as leave
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
