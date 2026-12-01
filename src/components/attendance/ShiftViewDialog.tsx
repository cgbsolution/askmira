"use client";

import { Copy, Pencil } from "lucide-react";
import React from "react";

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
import { useApiQuery } from "@/hooks/useApiQuery";
import type { Assignment, Shift } from "@/lib/types/attendance";
import type { LegalEntity } from "@/lib/types/people";
import { todayISO } from "@/lib/utils";

import { OffDayCalendar } from "./OffDayCalendar";
import { shortTime, weeklyOffLabel } from "./shared";

/** Everything about a shift, read-only: its hours, its off days, and who works it. */
export function ShiftViewDialog({
  shift,
  site,
  entities,
  onClose,
  onEdit,
  onDuplicate,
}: {
  shift: Shift | null;
  /** Its plant or site and area, in words; "" for any location. */
  site: string;
  entities: LegalEntity[];
  onClose: () => void;
  onEdit: (shift: Shift) => void;
  onDuplicate: (shift: Shift) => void;
}) {
  const assignments = useApiQuery<Assignment[]>(shift ? "/attendance/assignments" : null);
  const today = todayISO();
  const assigned =
    shift && assignments.data
      ? new Set(
          assignments.data
            .filter(
              (row) =>
                row.shift_id === shift.id &&
                row.effective_from <= today &&
                (row.effective_to === null || row.effective_to >= today),
            )
            .map((row) => row.employee_id),
        ).size
      : null;
  const companies = shift
    ? entities.filter((entity) => entity.default_shift_id === shift.id).map((entity) => entity.name)
    : [];

  const facts: [string, React.ReactNode][] = shift
    ? [
        [
          "Hours",
          `${shortTime(shift.start_time)}–${shortTime(shift.end_time)}${shift.is_night_shift ? " (night)" : ""}`,
        ],
        ["Off days", weeklyOffLabel(shift)],
        ["Break", `${shift.break_minutes} min, counted as working time`],
        ["Grace in / out", `${shift.grace_in_minutes} / ${shift.grace_out_minutes} min`],
        [
          "Half / full day",
          `${shift.half_day_threshold_minutes} / ${shift.full_day_threshold_minutes} min worked`,
        ],
        ["Site", site || "Any location"],
        ...(shift.allowance_per_day
          ? [["Allowance", `₹${shift.allowance_per_day} a day`] as [string, string]]
          : []),
        ...(shift.min_headcount
          ? [["Fewest people needed", String(shift.min_headcount)] as [string, string]]
          : []),
        [
          "Assigned today",
          assignments.error
            ? "Could not be loaded"
            : assigned === null
              ? "Loading…"
              : `${assigned} ${assigned === 1 ? "person" : "people"}`,
        ],
        ...(companies.length > 0
          ? [["Work week of", companies.join(", ")] as [string, string]]
          : []),
      ]
    : [];

  return (
    <Dialog open={shift !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        {shift && (
          <>
            <DialogHeader>
              <DialogTitle className="flex flex-wrap items-center gap-2">
                {shift.name}
                {shift.is_default && <Badge variant="success">Default</Badge>}
                {!shift.active && <Badge variant="muted">Inactive</Badge>}
              </DialogTitle>
              <DialogDescription>
                {shift.code}
                {shift.is_default &&
                  ". Also applies to anyone with no shift, roster or company work week of their own."}
              </DialogDescription>
            </DialogHeader>

            <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
              {facts.map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className="text-sm font-medium text-foreground">{value}</dd>
                </div>
              ))}
            </dl>
            <OffDayCalendar key={shift.id} rule={shift} />

            <DialogFooter>
              <Button variant="outline" onClick={onClose}>
                Close
              </Button>
              <Button variant="outline" onClick={() => onDuplicate(shift)}>
                <Copy /> Duplicate
              </Button>
              <Button onClick={() => onEdit(shift)}>
                <Pencil /> Edit
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
