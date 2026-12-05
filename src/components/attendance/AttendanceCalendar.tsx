"use client";

import type { ColumnDef } from "@tanstack/react-table";
import {
  BadgeCheck,
  Briefcase,
  CalendarCheck,
  CalendarDays,
  ClipboardList,
  Clock,
  Fingerprint,
  House,
  List,
  ListChecks,
  Lock,
  PencilLine,
  Plane,
  UserX,
} from "lucide-react";
import React, { useEffect, useMemo, useState } from "react";
import type { DayButton } from "react-day-picker";

import { DataTable } from "@/components/common/data-table/DataTable";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Calendar, CalendarDayButton } from "@/components/ui/calendar";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useApiQuery } from "@/hooks/useApiQuery";
import type {
  AttendanceDay,
  AttendanceStatus,
  CalendarHoliday,
  CalendarLeave,
  DayTag,
  MyAttendancePeriod,
  Punch,
  Regularisation,
  RegularisationKind,
  ShiftBrief,
} from "@/lib/types/attendance";
import { cn, formatDay, formatDays, parseISODate, toISODate } from "@/lib/utils";

import { KIND_LABELS } from "./AttendanceRequestDialog";
import { AttendanceMap } from "./AttendanceMap";
import { PunchLocation } from "./location";
import { MarkDaysPanel } from "./MarkDaysPanel";
import { MarkLeaveDialog } from "./MarkLeaveDialog";
import { PunchPhoto } from "./PunchPhoto";
import {
  formatClock,
  formatMinutes,
  LoadError,
  monthBounds,
  shortTime,
  STATUS_LABELS,
  StatusBadge,
} from "./shared";

/** What a day is, whether or not it has been computed — for the day panel. */
type CellKind =
  | AttendanceStatus
  | "leave_pending"
  | "today"
  | "upcoming"
  | "not_computed"
  | "before_joining"
  | "after_exit";

/** Days outside the person's employment: nothing to show or mark. */
function outsideEmployment(kind: CellKind): boolean {
  return kind === "before_joining" || kind === "after_exit";
}

interface CellInfo {
  kind: CellKind;
  /** The colour the API gave the day; null leaves it blank. */
  tag: DayTag | null;
  row: AttendanceDay | null;
  holiday: CalendarHoliday | null;
  leave: CalendarLeave | null;
  pending: Regularisation | null;
}

/**
 * The calendar's eight day tags, in the order the legend lists them. The API
 * decides which tag a day wears (services/attendance/calendar_tags.py); this
 * only names and colours them. Literal class names: Tailwind only generates
 * what it can see.
 */
/**
 * What one day is called. The legend groups absent and missed-punch days under
 * one colour, but a single day is one or the other, never both.
 */
function tagLabel(tag: DayTag, status: AttendanceStatus | undefined): string {
  if (tag === "absent" && status === "needs_regularisation") return "Missed punch";
  if (tag === "absent" && status) return "Absent";
  return DAY_TAGS[tag].label;
}

export const DAY_TAGS: Record<DayTag, { label: string; circle: string; swatch: string }> = {
  absent: {
    label: "Absent / Missed punch",
    circle: "bg-day-absent text-day-absent-foreground",
    swatch: "bg-day-absent",
  },
  week_off: {
    label: "Week off",
    circle: "bg-day-week-off text-day-week-off-foreground",
    swatch: "bg-day-week-off",
  },
  unapproved_leave: {
    label: "Unapproved leave",
    circle: "bg-day-unapproved-leave text-day-unapproved-leave-foreground",
    swatch: "bg-day-unapproved-leave",
  },
  partial: {
    label: "Partial",
    circle: "bg-day-partial text-day-partial-foreground",
    swatch: "bg-day-partial",
  },
  holiday: {
    label: "Holiday",
    circle: "bg-day-holiday text-day-holiday-foreground",
    swatch: "bg-day-holiday",
  },
  approved_leave: {
    label: "Approved leave",
    circle: "bg-day-approved-leave text-day-approved-leave-foreground",
    swatch: "bg-day-approved-leave",
  },
  full_day: {
    label: "Full day",
    circle: "bg-day-full text-day-full-foreground",
    swatch: "bg-day-full",
  },
  optional_holiday: {
    label: "Optional holiday",
    circle: "bg-day-optional-holiday text-day-optional-holiday-foreground",
    swatch: "bg-day-optional-holiday",
  },
};

/** What the day panel says about a day with no tag. */
const UNTAGGED_LABELS: Partial<Record<CellKind, string>> = {
  today: "Today — in progress",
  upcoming: "Working day",
  not_computed: "Not worked out yet",
  before_joining: "Before joining",
  after_exit: "After exit",
};

const weekdayNarrow = new Intl.DateTimeFormat("en-IN", { weekday: "narrow" });
const dayMonth = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" });

/** "25 OCT" — the day panel's heading, as on the old HRMS calendar. */
function dayHeading(iso: string): string {
  return dayMonth.format(parseISODate(iso)).toUpperCase();
}

// The month band: maroon, month in the middle, arrows either side.
const NAV_BUTTON = cn(
  buttonVariants({ variant: "ghost" }),
  "size-9 p-0 text-primary-foreground select-none hover:bg-primary-foreground/15 hover:text-primary-foreground aria-disabled:opacity-50 [&_svg]:size-5",
);

/**
 * Open the correction dialog for a day. `status` presets "The day should be"
 * when HR picked Full day, Half day or Absent from the day panel.
 */
export type OnRequest = (
  kind: RegularisationKind,
  date: string,
  day: AttendanceDay | null,
  isLocked: boolean,
  today: string,
  status?: AttendanceStatus,
) => void;

const APPROVED_LABELS: Record<RegularisationKind, string> = {
  missed_punch: "Missed punch approved",
  status_change: "Correction approved",
  on_duty: "On duty approved",
  work_from_home: "Work from home approved",
};

/** How a regularised day came about: HR marked it, or a request was approved. */
export function correctionLabel(day: AttendanceDay): { label: string; manual: boolean } | null {
  if (!day.is_regularised) return null;
  const correction = day.correction;
  if (!correction) return { label: "Regularised", manual: false };
  if (correction.marked_manually) return { label: "Marked manually", manual: true };
  return { label: APPROVED_LABELS[correction.kind], manual: false };
}

function CorrectionBadge({ day }: { day: AttendanceDay }) {
  const found = correctionLabel(day);
  if (!found) return null;
  return (
    <Badge variant={found.manual ? "secondary" : "outline"}>
      {found.manual ? <PencilLine /> : <BadgeCheck />} {found.label}
    </Badge>
  );
}

/**
 * One person's month as a calendar: every day, computed or not.
 *
 * Computed days show their status. Days without a row are described from what
 * the API says about them — a holiday, leave, a week off on today's shift, or
 * plainly "not computed yet" — never guessed. `employeeId` shows somebody
 * else's month (a manager or HR looking at a team member) without actions.
 */
export function AttendanceCalendar({
  employeeId,
  employeeName,
  title = "My attendance",
  version = 0,
  regularisations = [],
  onRequest,
  canMark = false,
  onMarked,
}: {
  employeeId?: string;
  /** Whose month it is, when it is somebody else's; names the Mark leave dialog. */
  employeeName?: string;
  title?: string;
  version?: number;
  /** The signed-in person's own requests. HR looking at somebody else's calendar: loaded here. */
  regularisations?: Regularisation[];
  /** Absent for a read-only view. */
  onRequest?: OnRequest;
  /** Admin/HR: show "Mark this day as Full day / Half day / Absent", applied at once. */
  canMark?: boolean;
  /** Several days were marked at once: requests waiting on them are now closed. */
  onMarked?: () => void;
}) {
  const [month, setMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selected, setSelected] = useState(() => toISODate(new Date()));
  // HR picking several days to mark at once.
  const [picking, setPicking] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const pickedSet = useMemo(() => new Set(picked), [picked]);
  // HR marking the selected day as leave.
  const [leaveDay, setLeaveDay] = useState<string | null>(null);
  const { from, to } = monthBounds(month.getFullYear(), month.getMonth());
  const query = employeeId ? `&employee_id=${encodeURIComponent(employeeId)}` : "";
  const { data, error, isLoading, reload } = useApiQuery<MyAttendancePeriod>(
    `/attendance/period?from=${from}&to=${to}${query}`,
  );
  // Somebody else's waiting requests, where the signed-in person is the one who
  // decides them. HR is not shown the ones waiting on a manager; marking a day
  // closes its request all the same.
  const { data: theirRequests, reload: reloadTheirRequests } = useApiQuery<Regularisation[]>(
    canMark && employeeId ? `/attendance/regularisations?status=pending${query}` : null,
  );
  const requests = employeeId ? theirRequests : regularisations;

  useEffect(() => {
    if (version > 0) {
      reload();
      reloadTheirRequests();
    }
  }, [version, reload, reloadTheirRequests]);

  const byDate = useMemo(() => {
    const rows = new Map<string, AttendanceDay>();
    data?.days.forEach((row) => rows.set(row.attendance_date, row));
    return rows;
  }, [data]);
  const holidays = useMemo(
    () => new Map((data?.holidays ?? []).map((h) => [h.holiday_date, h])),
    [data],
  );
  const tags = useMemo(
    () => new Map((data?.day_tags ?? []).map((entry) => [entry.day, entry.tag])),
    [data],
  );
  const leaves = useMemo(() => {
    const map = new Map<string, CalendarLeave>();
    // Approved wins over pending for the same date.
    (data?.leaves ?? []).forEach((leave) => {
      const current = map.get(leave.leave_date);
      if (!current || leave.status === "approved") map.set(leave.leave_date, leave);
    });
    return map;
  }, [data]);
  const pendingByDate = useMemo(() => {
    const map = new Map<string, Regularisation>();
    (requests ?? [])
      .filter((r) => r.status === "pending")
      .forEach((r) => map.set(r.attendance_date, r));
    return map;
  }, [requests]);
  const shifts = useMemo(
    () => new Map((data?.shifts ?? []).map((shift) => [shift.id, shift])),
    [data],
  );

  const today = data?.today ?? toISODate(new Date());

  const describe = (iso: string): CellInfo => {
    const row = byDate.get(iso) ?? null;
    const holiday = holidays.get(iso) ?? null;
    const leave = leaves.get(iso) ?? null;
    const pending = pendingByDate.get(iso) ?? null;
    const base = { row, holiday, leave, pending, tag: tags.get(iso) ?? null };
    if (row) return { ...base, kind: row.status };
    if (data?.date_of_joining && iso < data.date_of_joining) {
      return { ...base, kind: "before_joining", tag: null };
    }
    if (data?.date_of_exit && iso > data.date_of_exit) {
      return { ...base, kind: "after_exit", tag: null };
    }
    if (holiday) return { ...base, kind: "holiday" };
    if (leave?.status === "approved") return { ...base, kind: "on_leave" };
    if (leave) return { ...base, kind: "leave_pending" };
    if (iso === today) return { ...base, kind: "today" };
    if (iso > today) {
      return { ...base, kind: base.tag === "week_off" ? "week_off" : "upcoming" };
    }
    return { ...base, kind: "not_computed" };
  };

  const selectedInfo = describe(selected);

  const DayCell = (props: React.ComponentProps<typeof DayButton>) => {
    const iso = toISODate(props.day.date);
    const info = describe(iso);
    const correction = info.row ? correctionLabel(info.row) : null;
    const style = info.tag ? DAY_TAGS[info.tag] : null;
    const isSelected = picking ? pickedSet.has(iso) : iso === selected;
    const said = info.tag
      ? tagLabel(info.tag, info.row?.status)
      : (UNTAGGED_LABELS[info.kind] ?? STATUS_LABELS[info.kind as AttendanceStatus]);
    return (
      <CalendarDayButton
        {...props}
        aria-label={`${formatDay(iso, true)}: ${said ?? ""}${iso === today ? ", today" : ""}`}
        className={cn(
          "group/daybtn aspect-auto size-auto h-auto w-full min-w-0 gap-1 rounded-full bg-transparent py-1 hover:bg-transparent",
          "data-[selected-single=true]:bg-transparent data-[selected-single=true]:text-foreground",
          "[&>span]:text-sm [&>span]:opacity-100",
        )}
      >
        <span
          className={cn(
            "relative flex size-9 items-center justify-center rounded-full font-semibold tabular-nums transition-shadow sm:size-10 lg:size-11",
            style
              ? style.circle
              : outsideEmployment(info.kind)
                ? "text-muted-foreground/50"
                : "text-foreground group-hover/daybtn:bg-muted",
            style && "group-hover/daybtn:ring-2 group-hover/daybtn:ring-border",
            isSelected && "ring-2 ring-primary ring-offset-2 ring-offset-card group-hover/daybtn:ring-primary",
          )}
        >
          {props.day.date.getDate()}
          {info.pending && (
            <span
              aria-hidden
              className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full bg-accent ring-2 ring-card"
            />
          )}
          {correction && (
            <span
              aria-hidden
              className="absolute -right-1 -bottom-1 flex size-4 items-center justify-center rounded-full bg-card text-foreground shadow-xs ring-1 ring-border"
            >
              {correction.manual ? (
                <PencilLine className="size-2.5" />
              ) : (
                <BadgeCheck className="size-2.5" />
              )}
            </span>
          )}
        </span>
        <span
          aria-hidden
          className={cn("size-1 rounded-full", iso === today ? "bg-primary" : "bg-transparent")}
        />
      </CalendarDayButton>
    );
  };

  return (
    <Card tier="tier1" className="pb-0">
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          {title}
          {data?.is_locked && (
            <Badge variant="outline">
              <Lock /> Locked for payroll
            </Badge>
          )}
          {data?.date_of_exit && (
            <Badge variant="muted">Last working day {formatDay(data.date_of_exit, true)}</Badge>
          )}
        </CardTitle>
        <CardDescription>
          {data?.shift_today
            ? `${data.shift_today.name} ${shortTime(data.shift_today.start_time)}–${shortTime(data.shift_today.end_time)}${data.shift_today_is_default ? " (your project's or company's)" : ""}. Each day is judged once it is over, from punches, shift, leave and holidays.`
            : "Each day is judged once it is over, from punches, shift, leave and holidays."}
        </CardDescription>
        <CardAction className="flex flex-wrap justify-end gap-2">
          {canMark && onRequest && (
            <Button
              variant={picking ? "default" : "outline"}
              size="sm"
              aria-pressed={picking}
              onClick={() => {
                setPicking((current) => !current);
                setPicked([]);
              }}
            >
              <ListChecks /> {picking ? "Done selecting" : "Select several days"}
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              const now = new Date();
              setMonth(new Date(now.getFullYear(), now.getMonth(), 1));
              setSelected(toISODate(now));
            }}
          >
            Today
          </Button>
        </CardAction>
      </CardHeader>

      {isLoading && !data ? (
        <div className="space-y-4 px-6 pb-6">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
            {Array.from({ length: 6 }, (_, index) => (
              <Skeleton key={index} className="h-16" />
            ))}
          </div>
          <Skeleton className="h-96 w-full" />
        </div>
      ) : error ? (
        <LoadError error={error} onRetry={reload} />
      ) : data ? (
        <>
          <CardContent className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <Figure label="Payable days" value={formatDays(data.summary.payable_days)} />
            <Figure label="LOP days" value={formatDays(data.summary.lop_days)} />
            <Figure label="Present" value={String(data.summary.present_days)} />
            <Figure label="Late marks" value={String(data.summary.late_count)} />
            <Figure
              label="Overtime"
              value={formatMinutes(data.days.reduce((sum, d) => sum + (d.overtime_minutes ?? 0), 0))}
            />
            <Figure
              label="Needs regularisation"
              value={String(data.summary.needs_regularisation)}
              emphasis={data.summary.needs_regularisation > 0}
            />
          </CardContent>

          {data.has_no_shift && (
            <CardContent>
              <Alert variant="warning">
                <Clock />
                <AlertTitle>No shift applies</AlertTitle>
                <AlertDescription>
                  Without a shift a day cannot be judged present or absent, so days show as needing
                  regularisation. HR assigns shifts, or sets a company default, under Shifts &amp;
                  rosters.
                </AlertDescription>
              </Alert>
            </CardContent>
          )}

          <Tabs defaultValue="calendar" className="gap-0">
            <CardContent className="pb-4">
              <TabsList>
                <TabsTrigger value="calendar">
                  <CalendarDays /> Calendar
                </TabsTrigger>
                <TabsTrigger value="list">
                  <List /> List
                </TabsTrigger>
              </TabsList>
            </CardContent>

            <TabsContent value="calendar">
              <CardContent className="grid gap-6 pb-6 xl:grid-cols-[minmax(0,1fr)_300px]">
                <div className="min-w-0">
                  {picking && (
                    <p className="mb-3 text-sm text-muted-foreground" aria-live="polite">
                      Click the days to mark; click again to leave one out. Days ahead of today cannot be
                      marked
                      {data.date_of_exit
                        ? `, nor days after the last working day (${formatDay(data.date_of_exit, true)})`
                        : ""}
                      .
                    </p>
                  )}
                  <Calendar
                    {...(picking
                      ? {
                          mode: "multiple" as const,
                          selected: picked.map(parseISODate),
                          onSelect: (dates: Date[] | undefined) =>
                            setPicked((dates ?? []).map(toISODate).sort()),
                          disabled: (date: Date) => {
                            const iso = toISODate(date);
                            return (
                              iso > today ||
                              Boolean(data.date_of_joining && iso < data.date_of_joining) ||
                              Boolean(data.date_of_exit && iso > data.date_of_exit)
                            );
                          },
                        }
                      : {
                          mode: "single" as const,
                          required: true as const,
                          selected: parseISODate(selected),
                          onSelect: (date: Date | undefined) => date && setSelected(toISODate(date)),
                        })}
                    month={month}
                    onMonthChange={setMonth}
                    showOutsideDays={false}
                    weekStartsOn={0}
                    formatters={{ formatWeekdayName: (date) => weekdayNarrow.format(date) }}
                    className="w-full p-0"
                    classNames={{
                      root: "w-full",
                      months: "relative flex w-full flex-col",
                      month: "flex w-full min-w-0 flex-col",
                      nav: "absolute inset-x-0 top-0 z-10 flex h-14 items-center justify-between px-2 sm:px-4",
                      button_previous: NAV_BUTTON,
                      button_next: NAV_BUTTON,
                      month_caption:
                        "flex h-14 items-center justify-center rounded-t-lg bg-primary px-14 text-primary-foreground",
                      caption_label: "text-base font-semibold select-none sm:text-lg",
                      month_grid: "w-full table-fixed border-collapse",
                      weekdays: "flex rounded-b-lg bg-primary px-1 pb-3",
                      weekday:
                        "min-w-0 flex-1 text-center text-sm font-semibold text-primary-foreground/85 select-none",
                      week: "mt-2 flex w-full px-1",
                      day: "relative min-w-0 flex-1 p-0 select-none",
                      today: "",
                    }}
                    components={{ DayButton: DayCell }}
                  />
                  <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-2.5 text-sm text-foreground">
                    {(Object.keys(DAY_TAGS) as DayTag[]).map((tag) => (
                      <li key={tag} className="flex items-center gap-2">
                        <span className={cn("size-3.5 rounded-[3px]", DAY_TAGS[tag].swatch)} />
                        {DAY_TAGS[tag].label}
                      </li>
                    ))}
                  </ul>
                  <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted-foreground">
                    <li className="flex items-center gap-1.5">
                      <span className="size-2 rounded-full bg-accent" /> Request pending
                    </li>
                    <li className="flex items-center gap-1.5">
                      <PencilLine className="size-3" /> Marked manually
                    </li>
                    <li className="flex items-center gap-1.5">
                      <BadgeCheck className="size-3" /> Request approved
                    </li>
                    <li className="flex items-center gap-1.5">
                      <span className="size-1 rounded-full bg-primary" /> Today
                    </li>
                  </ul>
                </div>

                {picking ? (
                  <MarkDaysPanel
                    employeeId={employeeId}
                    picked={picked}
                    waiting={picked.filter((iso) => pendingByDate.has(iso))}
                    isLocked={data.is_locked}
                    onClear={() => setPicked([])}
                    onMarked={() => {
                      setPicked([]);
                      reload();
                      reloadTheirRequests();
                      onMarked?.();
                    }}
                  />
                ) : (
                <DayDetail
                  iso={selected}
                  info={selectedInfo}
                  shift={
                    selectedInfo.row?.shift_id ? (shifts.get(selectedInfo.row.shift_id) ?? null) : null
                  }
                  employeeId={employeeId}
                  today={today}
                  isLocked={data.is_locked}
                  onRequest={onRequest}
                  canMark={canMark}
                  onMarkLeave={() => setLeaveDay(selected)}
                />
                )}
              </CardContent>
            </TabsContent>

            <TabsContent value="list">
              <DayList
                days={data.days}
                shifts={shifts}
                today={today}
                isLocked={data.is_locked}
                onRequest={onRequest}
              />
            </TabsContent>
          </Tabs>
          {canMark && onRequest && (
            <MarkLeaveDialog
              open={leaveDay !== null}
              onOpenChange={(open) => !open && setLeaveDay(null)}
              date={leaveDay ?? selected}
              employeeId={employeeId}
              employeeName={employeeName}
              isLocked={data.is_locked}
              onMarked={() => {
                reload();
                reloadTheirRequests();
                onMarked?.();
              }}
            />
          )}
        </>
      ) : null}
    </Card>
  );
}

function Figure({ label, value, emphasis = false }: { label: string; value: string; emphasis?: boolean }) {
  return (
    <div className="rounded-md border border-border px-3 py-2.5">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p
        className={cn(
          "mt-0.5 text-xl font-semibold tabular-nums",
          emphasis ? "text-destructive" : "text-foreground",
        )}
      >
        {value}
      </p>
    </div>
  );
}

function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium tabular-nums">{value}</span>
    </div>
  );
}

function DayDetail({
  iso,
  info,
  shift,
  employeeId,
  today,
  isLocked,
  onRequest,
  canMark,
  onMarkLeave,
}: {
  iso: string;
  info: CellInfo;
  shift: ShiftBrief | null;
  employeeId?: string;
  today: string;
  isLocked: boolean;
  onRequest?: OnRequest;
  canMark: boolean;
  /** HR: open Mark leave for this day. */
  onMarkLeave: () => void;
}) {
  const query = employeeId ? `&employee_id=${encodeURIComponent(employeeId)}` : "";
  const hasHappened = iso <= today;
  const punches = useApiQuery<Punch[]>(
    hasHappened && !outsideEmployment(info.kind)
      ? `/attendance/punches?from=${iso}&to=${iso}${query}`
      : null,
  );
  const row = info.row;
  const canCorrect = hasHappened && !outsideEmployment(info.kind);
  // A waiting request stops a second request, never a change HR applies at once.
  const heldByRequest = Boolean(info.pending) && !canMark;
  // Leave is for a working day with no leave on it yet, past or ahead.
  const offDay = info.kind === "holiday" || info.kind === "week_off";
  const onLeave = info.kind === "on_leave" || info.leave?.status === "approved";
  const leaveBlocked = offDay
    ? "A week off or holiday is not a leave day."
    : onLeave
      ? "Already on approved leave. Cancel it under Leave → Requests to change it."
      : null;

  return (
    <div className="flex flex-col gap-4 rounded-lg border border-border p-4">
      <div>
        <div className="flex gap-3">
          <span
            aria-hidden
            className={cn(
              "w-1 shrink-0 self-stretch rounded-full",
              info.tag ? DAY_TAGS[info.tag].swatch : "bg-border",
            )}
          />
          <div className="min-w-0">
            <p className="text-2xl font-semibold tracking-tight tabular-nums">{dayHeading(iso)}</p>
            <p className="text-base text-muted-foreground">
              {info.tag
                ? tagLabel(info.tag, info.row?.status)
                : (UNTAGGED_LABELS[info.kind] ?? STATUS_LABELS[info.kind as AttendanceStatus])}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {weekdayLong.format(parseISODate(iso))}, {formatDay(iso, true)}
              {iso === today ? " · Today" : ""}
            </p>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {row ? (
            <StatusBadge status={row.status} />
          ) : info.kind === "holiday" ? (
            <Badge variant="muted">{info.holiday?.is_optional ? "Optional holiday" : "Holiday"}</Badge>
          ) : info.kind === "on_leave" ? (
            <Badge variant="secondary">On leave</Badge>
          ) : info.kind === "leave_pending" ? (
            <Badge variant="outline">Leave pending</Badge>
          ) : info.kind === "week_off" ? (
            <Badge variant="muted">Week off</Badge>
          ) : info.kind === "not_computed" ? (
            <Badge variant="outline">Not computed yet</Badge>
          ) : info.kind === "today" ? (
            <Badge variant="outline">In progress</Badge>
          ) : null}
          {row && <CorrectionBadge day={row} />}
          {info.pending && (
            <Badge variant="warning">{KIND_LABELS[info.pending.kind]} pending</Badge>
          )}
        </div>
      </div>

      {info.kind === "after_exit" && (
        <p className="text-sm text-muted-foreground">
          This is after their last working day, so there is nothing to mark. If the exit date is
          wrong, correct it on the profile first.
        </p>
      )}

      {(info.holiday || info.leave) && (
        <div className="space-y-0.5 text-sm text-muted-foreground">
          {info.holiday && (
            <p>
              {info.holiday.is_optional ? "Optional holiday" : "Holiday"}: {info.holiday.name}
              {info.holiday.is_paid ? "" : " (unpaid)"}
            </p>
          )}
          {info.leave && (
            <p>
              {info.leave.leave_type}
              {info.leave.is_half_day ? " (half day)" : ""} —{" "}
              {info.leave.status === "pending" ? "waiting for approval" : "approved"}
            </p>
          )}
        </div>
      )}

      {row && (
        <div className="space-y-1.5">
          <Fact label="First in" value={formatClock(row.first_in)} />
          <Fact label="Last out" value={formatClock(row.last_out)} />
          <Fact label="Worked" value={formatMinutes(row.worked_minutes)} />
          {row.late_by_minutes > 0 && (
            <Fact label="Late by" value={formatMinutes(row.late_by_minutes)} />
          )}
          {row.early_by_minutes > 0 && (
            <Fact label="Left early by" value={formatMinutes(row.early_by_minutes)} />
          )}
          {row.overtime_minutes > 0 && (
            <Fact label="Overtime" value={formatMinutes(row.overtime_minutes)} />
          )}
          {shift && (
            <Fact
              label="Shift"
              value={`${shift.name} ${shortTime(shift.start_time)}–${shortTime(shift.end_time)}`}
            />
          )}
          {row.correction ? (
            <p className="pt-1 text-xs text-muted-foreground">
              {row.correction.marked_manually ? "Marked by " : "Approved by "}
              {row.correction.by_name ?? "HR"}
              {row.correction.decided_at
                ? ` on ${formatDay(row.correction.decided_at.slice(0, 10), true)}`
                : ""}
              {`: ${row.correction.reason}`}
            </p>
          ) : (
            row.computation_note && (
              <p className="pt-1 text-xs text-muted-foreground">{row.computation_note}</p>
            )
          )}
        </div>
      )}

      {hasHappened && !outsideEmployment(info.kind) && (
        <>
          <Separator />
          <div>
            <p className="mb-2 flex items-center gap-1.5 text-sm font-medium">
              <Fingerprint className="size-4" /> Punches
            </p>
            {punches.isLoading ? (
              <Skeleton className="h-8 w-full" />
            ) : punches.error ? (
              <LoadError error={punches.error} onRetry={punches.reload} />
            ) : (punches.data ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">No punches recorded.</p>
            ) : (
              <ul className="grid gap-1.5">
                {(punches.data ?? []).map((punch) => (
                  <li
                    key={punch.id}
                    className="flex flex-col gap-0.5 rounded-md border border-border px-2.5 py-1.5"
                  >
                    <span className="flex items-center gap-1.5 text-xs">
                      <Badge variant={punch.direction === "in" ? "success" : "secondary"}>
                        {punch.direction === "in" ? "In" : "Out"}
                      </Badge>
                      <span className="font-medium tabular-nums">{formatClock(punch.punched_at)}</span>
                      <span className="text-muted-foreground">{punch.source.replace("_", " ")}</span>
                    </span>
                    <span className="flex flex-wrap items-center gap-2">
                      <PunchLocation punch={punch} />
                      <PunchPhoto punch={punch} />
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {(punches.data ?? []).some((p) => p.latitude !== null) && (
              <AttendanceMap
                className="mt-3 h-44"
                places={[]}
                live={null}
                points={(punches.data ?? [])
                  .filter((p) => p.latitude !== null && p.longitude !== null)
                  .map((p) => ({
                    id: p.id,
                    latitude: p.latitude as number,
                    longitude: p.longitude as number,
                    label: `${p.direction === "in" ? "In" : "Out"} ${formatClock(p.punched_at)}`,
                    kind: p.direction,
                  }))}
              />
            )}
          </div>
        </>
      )}

      {onRequest && canMark && !outsideEmployment(info.kind) && (
        <>
          <Separator />
          <div>
            <p className="mb-2 text-sm font-medium">Mark this day as</p>
            <div className="grid grid-cols-2 gap-2">
              {canCorrect &&
                (
                  [
                    ["present", "Full day", CalendarCheck],
                    ["half_day", "Half day", Clock],
                    ["absent", "Absent", UserX],
                  ] as const
                ).map(([status, label, Icon]) => (
                  <Button
                    key={status}
                    variant={row?.status === status ? "secondary" : "outline"}
                    size="sm"
                    className="px-2"
                    onClick={() => onRequest("status_change", iso, row, isLocked, today, status)}
                  >
                    <Icon /> {label}
                  </Button>
                ))}
              <Button
                variant={onLeave ? "secondary" : "outline"}
                size="sm"
                className="px-2"
                disabled={leaveBlocked !== null}
                onClick={onMarkLeave}
              >
                <Plane /> Leave
              </Button>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              {leaveBlocked && <>{leaveBlocked} </>}
              {canCorrect
                ? "Applied at once; Leave is taken from the leave balance. A correction waiting for this day is closed and the employee is told."
                : "A day ahead can only be marked as leave, taken from the leave balance."}
            </p>
          </div>
        </>
      )}

      {onRequest && canMark && canCorrect && (
        <Button
          variant="outline"
          size="sm"
          className="justify-start"
          onClick={() => onRequest("missed_punch", iso, row, isLocked, today)}
        >
          <Fingerprint /> Add missed punch
        </Button>
      )}

      {onRequest && !canMark && !outsideEmployment(info.kind) && (
        <>
          <Separator />
          <div className="grid gap-2">
            {canCorrect && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  className="justify-start"
                  disabled={heldByRequest}
                  onClick={() => onRequest("missed_punch", iso, row, isLocked, today)}
                >
                  <Fingerprint /> Missed punch
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="justify-start"
                  disabled={heldByRequest}
                  onClick={() => onRequest("status_change", iso, row, isLocked, today)}
                >
                  <PencilLine /> Correct attendance
                </Button>
              </>
            )}
            <Button
              variant="outline"
              size="sm"
              className="justify-start"
              disabled={heldByRequest}
              onClick={() => onRequest("on_duty", iso, row, isLocked, today)}
            >
              <Briefcase /> On duty
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="justify-start"
              disabled={heldByRequest}
              onClick={() => onRequest("work_from_home", iso, row, isLocked, today)}
            >
              <House /> Work from home
            </Button>
            {info.pending && (
              <p className="text-xs text-muted-foreground">
                A request for this day is waiting for a decision. Withdraw it below to ask for
                something different.
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/** Hours on the log's strip: 06:00 to midnight, one cell per hour. */
const STRIP_START_HOUR = 6;
const STRIP_HOURS = 18;

function hourOf(iso: string): number {
  const at = new Date(iso);
  return at.getHours() + at.getMinutes() / 60;
}

function clockHours(hhmmss: string): number {
  const [hours, minutes] = hhmmss.split(":").map(Number);
  return hours + minutes / 60;
}

function overlap(a0: number, a1: number, b0: number, b1: number): number {
  return Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));
}

/**
 * The day at a glance: each hour from 06:00 is a cell — worked (filled),
 * scheduled but not worked (tinted), or neither. Cells rather than a sized
 * bar keep it to static classes.
 */
function HourStrip({ day, shift }: { day: AttendanceDay; shift: ShiftBrief | null }) {
  const worked =
    day.first_in && day.last_out
      ? [hourOf(day.first_in), Math.max(hourOf(day.first_in), hourOf(day.last_out) || 24)]
      : null;
  let scheduled: [number, number] | null = null;
  if (shift) {
    const from = clockHours(shift.start_time);
    const to = clockHours(shift.end_time);
    scheduled = [from, to > from ? to : 24];
  }
  return (
    <div className="w-40 xl:w-56">
      <div className="grid grid-cols-[repeat(18,minmax(0,1fr))] gap-px overflow-hidden rounded-full">
        {Array.from({ length: STRIP_HOURS }, (_, index) => {
          const hour = STRIP_START_HOUR + index;
          const isWorked = worked !== null && overlap(hour, hour + 1, worked[0], worked[1]) >= 0.5;
          const isScheduled =
            scheduled !== null && overlap(hour, hour + 1, scheduled[0], scheduled[1]) >= 0.5;
          return (
            <span
              key={hour}
              className={cn(
                "h-2",
                isWorked ? "bg-success" : isScheduled ? "bg-success/20" : "bg-muted",
              )}
            />
          );
        })}
      </div>
      <div className="mt-0.5 flex justify-between text-[10px] text-muted-foreground tabular-nums">
        <span>06</span>
        <span>12</span>
        <span>18</span>
        <span>24</span>
      </div>
    </div>
  );
}

const weekdayShort = new Intl.DateTimeFormat("en-IN", { weekday: "short" });
const weekdayLong = new Intl.DateTimeFormat("en-IN", { weekday: "long" });

function DayList({
  days,
  shifts,
  today,
  isLocked,
  onRequest,
}: {
  days: AttendanceDay[];
  shifts: Map<string, ShiftBrief>;
  today: string;
  isLocked: boolean;
  onRequest?: OnRequest;
}) {
  const sorted = [...days].sort((a, b) => b.attendance_date.localeCompare(a.attendance_date));
  const columns: ColumnDef<AttendanceDay>[] = [
    {
      accessorKey: "attendance_date",
      header: "Day",
      meta: {
        cellClassName: "whitespace-nowrap",
        text: (day) =>
          `${weekdayShort.format(parseISODate(day.attendance_date))} ${formatDay(day.attendance_date, true)}`,
      },
      cell: ({ row }) => (
        <>
          <span className="block font-medium">{formatDay(row.original.attendance_date)}</span>
          <span className="text-xs text-muted-foreground">
            {weekdayShort.format(parseISODate(row.original.attendance_date))}
          </span>
        </>
      ),
    },
    {
      accessorKey: "status",
      header: "Status",
      meta: {
        text: (day) => {
          const found = correctionLabel(day);
          return `${STATUS_LABELS[day.status]}${found ? `, ${found.label.toLowerCase()}` : ""}`;
        },
      },
      cell: ({ row }) => (
        <div className="flex flex-col items-start gap-1">
          <StatusBadge status={row.original.status} />
          <CorrectionBadge day={row.original} />
        </div>
      ),
    },
    {
      id: "timeline",
      header: "Timeline",
      meta: { className: "hidden lg:table-cell", text: false },
      cell: ({ row }) => (
        <HourStrip
          day={row.original}
          shift={row.original.shift_id ? (shifts.get(row.original.shift_id) ?? null) : null}
        />
      ),
    },
    {
      id: "in_out",
      header: "In – Out",
      accessorFn: (day) => inOutText(day),
      meta: { cellClassName: "whitespace-nowrap tabular-nums" },
      cell: ({ row }) => inOutText(row.original) ?? "—",
    },
    {
      accessorKey: "worked_minutes",
      header: "Worked",
      meta: {
        cellClassName: "tabular-nums",
        text: (day) =>
          day.overtime_minutes > 0
            ? `${formatMinutes(day.worked_minutes)} +${formatMinutes(day.overtime_minutes)} overtime`
            : day.worked_minutes > 0
              ? formatMinutes(day.worked_minutes)
              : null,
      },
      cell: ({ row }) => (
        <>
          {row.original.worked_minutes > 0 ? formatMinutes(row.original.worked_minutes) : "—"}
          {row.original.overtime_minutes > 0 && (
            <span className="block text-xs text-muted-foreground">
              +{formatMinutes(row.original.overtime_minutes)} overtime
            </span>
          )}
        </>
      ),
    },
    {
      id: "arrival",
      header: "Arrival",
      accessorFn: (day) => arrivalText(day),
      meta: { className: "hidden md:table-cell" },
      cell: ({ row }) => {
        const day = row.original;
        const judged = day.status === "present" || day.status === "half_day";
        return !judged ? (
          <span className="text-xs text-muted-foreground">{day.computation_note ?? "—"}</span>
        ) : day.late_by_minutes > 0 ? (
          <Badge variant="warning">Late {formatMinutes(day.late_by_minutes)}</Badge>
        ) : (
          <Badge variant="success">On time</Badge>
        );
      },
    },
    ...(onRequest
      ? [
          {
            id: "actions",
            header: () => <span className="sr-only">Actions</span>,
            enableHiding: false,
            meta: { className: "text-right", text: false },
            cell: ({ row }) => {
              const day = row.original;
              return (
                !["week_off", "holiday", "on_leave"].includes(day.status) && (
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={day.attendance_date > today}
                    onClick={() =>
                      onRequest(
                        day.status === "needs_regularisation" ? "missed_punch" : "status_change",
                        day.attendance_date,
                        day,
                        isLocked,
                        today,
                      )
                    }
                  >
                    <PencilLine /> Regularise
                  </Button>
                )
              );
            },
          } satisfies ColumnDef<AttendanceDay>,
        ]
      : []),
  ];

  return (
    <DataTable
      bordered={false}
      columns={columns}
      data={sorted}
      noun="days"
      exportName={sorted.length > 0 ? `attendance-${sorted[0].attendance_date.slice(0, 7)}` : "attendance"}
      searchPlaceholder="Search days"
      empty={{
        icon: ClipboardList,
        title: "No attendance days yet this month",
        description:
          "A day appears here once it is over and judged, from punches, shift, leave and holidays.",
      }}
    />
  );
}

/** "09:02 – 18:10", or null for a day with no punches. */
function inOutText(day: AttendanceDay): string | null {
  return day.first_in || day.last_out
    ? `${formatClock(day.first_in)} – ${formatClock(day.last_out)}`
    : null;
}

/** What the Arrival column says: late or on time, or why the day was not judged. */
function arrivalText(day: AttendanceDay): string | null {
  if (day.status !== "present" && day.status !== "half_day") return day.computation_note;
  return day.late_by_minutes > 0 ? `Late ${formatMinutes(day.late_by_minutes)}` : "On time";
}
