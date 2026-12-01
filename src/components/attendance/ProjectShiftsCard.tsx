"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { FolderKanban, Loader2 } from "lucide-react";
import React, { useEffect, useState } from "react";
import { toast } from "sonner";

import { DataTable } from "@/components/common/data-table/DataTable";
import { DatePicker } from "@/components/common/DatePicker";
import { Alert, AlertDescription } from "@/components/ui/alert";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useApiQuery } from "@/hooks/useApiQuery";
import { put } from "@/lib/api";
import type { ProjectShift, ProjectShiftStep, Shift } from "@/lib/types/attendance";
import { formatDay, todayISO } from "@/lib/utils";

import { OffDayPreview } from "./OffDayCalendar";
import { errorDetail, shortTime, weeklyOffLabel } from "./shared";
import { Field, loadErrorProps } from "./ShiftsTab";

const COMPANY_WEEK = "__company";

/** The step in force on a date: the latest that has started (steps come latest first). */
export function projectStepOn(
  project: ProjectShift | null | undefined,
  day: string,
): ProjectShiftStep | null {
  return project?.steps.find((step) => step.effective_from <= day) ?? null;
}

/**
 * The shift each project works, and from when: its hours and its off days.
 * It applies to everyone on the project who has no shift or roster of their
 * own, ahead of their company's work week.
 */
export function ProjectShiftsCard() {
  const projects = useApiQuery<ProjectShift[]>("/attendance/project-shifts");
  const shifts = useApiQuery<Shift[]>("/attendance/shifts?include_inactive=true");
  const [editing, setEditing] = useState<ProjectShift | null>(null);
  const today = todayISO();
  const shiftById = new Map((shifts.data ?? []).map((shift) => [shift.id, shift]));
  const nameOf = (id: string | null | undefined) =>
    id ? (shiftById.get(id)?.name ?? "—") : "Company's work week";
  const current = (project: ProjectShift) => projectStepOn(project, today);
  const next = (project: ProjectShift) =>
    [...project.steps].reverse().find((step) => step.effective_from > today) ?? null;

  const columns: ColumnDef<ProjectShift>[] = [
    {
      accessorKey: "name",
      header: "Project",
      meta: { text: (row) => `${row.name}${row.active ? "" : " (closed)"}` },
      cell: ({ row }) => (
        <>
          <span className="font-medium text-foreground">{row.original.name}</span>
          {!row.original.active && (
            <Badge variant="muted" className="ml-2">
              Closed
            </Badge>
          )}
        </>
      ),
    },
    { accessorKey: "headcount", header: "People", meta: { cellClassName: "tabular-nums" } },
    { id: "shift", header: "Shift", accessorFn: (row) => nameOf(current(row)?.shift_id) },
    {
      id: "off",
      header: "Off days",
      accessorFn: (row) => {
        const shift = shiftById.get(current(row)?.shift_id ?? "");
        return shift ? weeklyOffLabel(shift) : "As the company";
      },
      meta: { cellClassName: "text-muted-foreground" },
    },
    {
      id: "since",
      header: "Since",
      accessorFn: (row) => {
        const step = current(row);
        return step ? formatDay(step.effective_from, true) : "—";
      },
      meta: { cellClassName: "whitespace-nowrap" },
    },
    {
      id: "next",
      header: "Next change",
      accessorFn: (row) => {
        const step = next(row);
        return step ? `${nameOf(step.shift_id)} from ${formatDay(step.effective_from, true)}` : "—";
      },
    },
    {
      id: "actions",
      header: () => <span className="sr-only">Actions</span>,
      enableHiding: false,
      meta: { className: "text-right", text: false },
      cell: ({ row }) => (
        <Button
          variant="outline"
          size="sm"
          aria-label={`Set the shift for ${row.original.name}`}
          onClick={() => setEditing(row.original)}
        >
          Set shift
        </Button>
      ),
    },
  ];

  return (
    <>
      <DataTable
        tier="tier1"
        title="Project shifts"
        description="The shift everyone on a project works, unless they have a shift or roster of their own. A person's own comes first, then the project's, then the company's, then the default shift."
        columns={columns}
        data={projects.data ?? []}
        getRowId={(row) => row.project_id}
        noun="projects"
        exportName="project-shifts"
        searchPlaceholder="Search projects"
        isLoading={projects.isLoading && !projects.data}
        loadingRows={3}
        {...loadErrorProps(projects.error ?? shifts.error, () => {
          projects.reload();
          shifts.reload();
        })}
        empty={{
          icon: FolderKanban,
          title: "No projects yet",
          description: "Add projects under Organisation. Each can then have its own shift.",
        }}
      />
      <ProjectShiftDialog
        project={editing}
        shifts={shifts.data ?? []}
        current={editing ? current(editing) : null}
        next={editing ? next(editing) : null}
        nameOf={nameOf}
        onClose={() => setEditing(null)}
        onSaved={() => {
          setEditing(null);
          projects.reload();
        }}
      />
    </>
  );
}

function ProjectShiftDialog({
  project,
  shifts,
  current,
  next,
  nameOf,
  onClose,
  onSaved,
}: {
  project: ProjectShift | null;
  shifts: Shift[];
  current: ProjectShiftStep | null;
  next: ProjectShiftStep | null;
  nameOf: (id: string | null | undefined) => string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [shiftId, setShiftId] = useState(COMPANY_WEEK);
  const [from, setFrom] = useState("");
  const [serverError, setServerError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!project) return;
    setShiftId(current?.shift_id ?? COMPANY_WEEK);
    setFrom(todayISO());
    setServerError(null);
    // Filled once, when it opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project]);

  // A shift for one site, or that needs courses, is given person by person.
  const options = shifts.filter(
    (shift) =>
      (shift.active && !shift.location_id && !(shift.required_course_ids ?? []).length) ||
      shift.id === shiftId,
  );
  const chosen = shifts.find((shift) => shift.id === shiftId);

  const save = async () => {
    if (!project || !from) return;
    setIsSaving(true);
    setServerError(null);
    try {
      await put(`/attendance/project-shifts/${project.project_id}`, {
        shift_id: shiftId === COMPANY_WEEK ? null : shiftId,
        effective_from: from,
      });
      toast.success(
        chosen
          ? `${project.name} works ${chosen.name} from ${formatDay(from, true)}`
          : `${project.name} follows the company's work week from ${formatDay(from, true)}`,
        {
          description:
            from < todayISO()
              ? "Recompute from that day to update days already worked out."
              : undefined,
        },
      );
      onSaved();
    } catch (caught) {
      setServerError(errorDetail(caught, "Could not set the project's shift."));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={project !== null} onOpenChange={(open) => !open && !isSaving && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Shift for {project?.name}</DialogTitle>
          <DialogDescription>
            For the people on it ({project?.headcount ?? 0}) who have no shift or roster of their
            own. Days before the date keep the shift they had.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <Field id="project-shift" label="Shift">
            <Select value={shiftId} onValueChange={setShiftId}>
              <SelectTrigger id="project-shift" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={COMPANY_WEEK}>Company&apos;s work week</SelectItem>
                {options.map((shift) => (
                  <SelectItem key={shift.id} value={shift.id}>
                    {shift.name} ({shortTime(shift.start_time)}–{shortTime(shift.end_time)}, off{" "}
                    {weeklyOffLabel(shift)})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {chosen && <OffDayPreview rule={chosen} startMonth={from || undefined} />}
          </Field>
          <Field
            id="project-shift-from"
            label="From"
            error={from ? undefined : "Choose the day it starts."}
          >
            <DatePicker id="project-shift-from" value={from} required onChange={setFrom} />
          </Field>
          {next && (
            <Alert>
              <AlertDescription>
                Already planned: {nameOf(next.shift_id)} from {formatDay(next.effective_from, true)}.
                A change on or before that day replaces it.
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
          <Button disabled={!from || isSaving} onClick={() => void save()}>
            {isSaving && <Loader2 className="animate-spin" />}
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
