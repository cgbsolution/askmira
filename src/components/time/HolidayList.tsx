"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { Check, Loader2, PartyPopper } from "lucide-react";
import React, { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { DataTable } from "@/components/common/data-table/DataTable";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { layersText } from "@/components/time/ProjectHolidayCalendar";
import { useApiQuery } from "@/hooks/useApiQuery";
import { ApiError, del, get, post } from "@/lib/api";
import type { Holiday, HolidayCalendar, OptionalHolidays } from "@/lib/types";
import { cn, parseISODate, toISODate } from "@/lib/utils";

/** "mine", "all", "company" or "project:<id>". */
type Filter = string;

const ANY_STATE = "__any_state";

/** Who a holiday is for, in words: National, the state, or the office. */
export function holidayScopeLabel(holiday: Holiday): string {
  if (holiday.scope === "location") {
    return holiday.location_name ?? "One office";
  }
  if (holiday.scope === "state") return holiday.state_code ?? "State";
  return "National";
}

/** "26 Jan". */
function dayAndMonth(holiday: Holiday): string {
  return new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short" }).format(
    parseISODate(holiday.holiday_date),
  );
}

/** "Monday". */
function weekday(holiday: Holiday): string {
  return new Intl.DateTimeFormat("en-IN", { weekday: "long" }).format(parseISODate(holiday.holiday_date));
}

/**
 * The Applies to column as text: "National", "KA", or "Bengaluru office · KA",
 * plus the company — and the project first for a project's own holiday
 * ("DXC INET", "DXC INET · KA").
 */
export function holidayAppliesTo(holiday: Holiday): string {
  const place = `${holidayScopeLabel(holiday)}${holiday.scope === "location" && holiday.state_code ? ` · ${holiday.state_code}` : ""}`;
  const parts = holiday.project_id
    ? [holiday.project_name ?? "One project", ...(holiday.scope === "national" ? [] : [place])]
    : [place];
  if (holiday.legal_entity_name) parts.push(holiday.legal_entity_name);
  return parts.join(" · ");
}

/** The holiday filters' value for a project's calendar. */
export const PROJECT_FILTER = "project:";

/**
 * The holiday calendar.
 *
 * By default your own: national holidays, your state's, your office's and
 * your project's — a Chennai employee has no use for Karnataka's list. HR can
 * look at a project, a state, a project in one state, or everything. Optional holidays are opted in to here, within the
 * yearly quota; a chosen one then counts as a holiday for you everywhere.
 */
export function HolidayList({
  version,
  isHr,
  hasEmployee,
}: {
  version: number;
  isHr: boolean;
  hasEmployee: boolean;
}) {
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(thisYear);
  const [filter, setFilter] = useState<Filter>(hasEmployee ? "mine" : "all");
  /** One state's holidays (with the national ones), on whichever calendar is shown. */
  const [stateFilter, setStateFilter] = useState(ANY_STATE);
  const [rows, setRows] = useState<Holiday[]>([]);
  const [allRows, setAllRows] = useState<Holiday[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const optional = useApiQuery<OptionalHolidays>(
    hasEmployee ? `/leave/optional-holidays?year=${year}` : null,
  );
  const { reload: reloadOptional } = optional;
  const calendars = useApiQuery<HolidayCalendar[]>(
    isHr ? `/leave/holiday-calendars?year=${year}` : null,
  );
  const projectCalendars = (calendars.data ?? []).filter((calendar) => calendar.project_id);
  const viewedProject = filter.startsWith(PROJECT_FILTER)
    ? projectCalendars.find((calendar) => `${PROJECT_FILTER}${calendar.project_id}` === filter)
    : undefined;

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    const params = new URLSearchParams({ year: String(year) });
    if (filter === "all") params.set("scope", "all");
    else if (filter === "company") params.set("scope", "company");
    else if (filter.startsWith(PROJECT_FILTER)) params.set("project_id", filter.slice(PROJECT_FILTER.length));
    if (filter !== "mine" && stateFilter !== ANY_STATE) params.set("state_code", stateFilter);
    Promise.all([
      get<Holiday[]>(`/leave/holidays?${params}`),
      isHr ? get<Holiday[]>(`/leave/holidays?year=${year}&scope=all`) : Promise.resolve([]),
    ])
      .then(([items, everything]) => {
        if (cancelled) return;
        setRows(items);
        setAllRows(everything);
      })
      .catch((error) => {
        if (!cancelled) {
          toast.error(error instanceof ApiError ? error.detail : "Could not load holidays.");
        }
      })
      .finally(() => !cancelled && setIsLoading(false));
    return () => {
      cancelled = true;
    };
  }, [year, filter, stateFilter, isHr, version, reloadKey]);

  const states = useMemo(
    () => Array.from(new Set(allRows.map((row) => row.state_code).filter(Boolean))).sort() as string[],
    [allRows],
  );

  const today = toISODate(new Date());
  const upcoming = rows.find((row) => row.holiday_date >= today && (!row.is_optional || row.selected));
  const quota = optional.data?.quota ?? 0;
  const chosen = optional.data?.chosen ?? 0;

  const toggle = async (holiday: Holiday) => {
    setBusyId(holiday.id);
    try {
      if (holiday.selected) {
        await del(`/leave/optional-holidays/${holiday.id}`);
        toast.success(`${holiday.name} withdrawn`);
      } else {
        await post(`/leave/optional-holidays/${holiday.id}`);
        toast.success(`${holiday.name} added to your holidays`);
      }
      reloadOptional();
      setReloadKey((key) => key + 1);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.detail : "Could not update your choice.");
    } finally {
      setBusyId(null);
    }
  };

  const actionColumn: ColumnDef<Holiday> = {
    id: "actions",
    header: "",
    enableHiding: false,
    meta: { className: "w-36 text-right", text: false },
    cell: ({ row }) => {
      const holiday = row.original;
      const canChoose = holiday.is_optional && holiday.applies_to_me && holiday.holiday_date >= today;
      return (
        canChoose && (
          <Button
            variant={holiday.selected ? "ghost" : "outline"}
            size="sm"
            disabled={busyId === holiday.id || (!holiday.selected && chosen >= quota)}
            onClick={() => void toggle(holiday)}
          >
            {busyId === holiday.id ? <Loader2 className="animate-spin" /> : !holiday.selected && <Check />}
            {holiday.selected ? "Withdraw" : "Take it"}
          </Button>
        )
      );
    },
  };

  const columns: ColumnDef<Holiday>[] = [
    {
      accessorKey: "holiday_date",
      header: "Date",
      meta: { cellClassName: "whitespace-nowrap tabular-nums", text: dayAndMonth },
      cell: ({ row }) => dayAndMonth(row.original),
    },
    { id: "day", header: "Day", accessorFn: weekday },
    {
      accessorKey: "name",
      header: "Holiday",
      meta: {
        text: (row) => (row.is_optional ? `${row.name} · ${row.selected ? "Optional · chosen" : "Optional"}` : row.name),
      },
      cell: ({ row }) => (
        <div className="flex flex-wrap items-center gap-2">
          <span className={cn(row.original.holiday_date >= today && "font-medium text-foreground")}>
            {row.original.name}
          </span>
          {upcoming?.id === row.original.id && <Badge variant="accent">Next</Badge>}
          {row.original.is_paid === false && <Badge variant="warning">Unpaid</Badge>}
          {row.original.is_optional &&
            (row.original.selected ? (
              <Badge variant="success">Optional · chosen</Badge>
            ) : (
              <Badge variant="outline">Optional</Badge>
            ))}
        </div>
      ),
    },
    {
      id: "applies_to",
      header: "Applies to",
      accessorFn: holidayAppliesTo,
      cell: ({ row }) =>
        row.original.scope === "national" && !row.original.project_id && !row.original.legal_entity_name ? (
          <span className="text-sm">National</span>
        ) : (
          <Badge variant="secondary">{holidayAppliesTo(row.original)}</Badge>
        ),
    },
    ...(hasEmployee ? [actionColumn] : []),
  ];

  return (
    <DataTable
      description={
        filter === "mine"
          ? "Your holidays: national ones, your state's and office's, and your project's."
          : viewedProject
            ? `What people on ${viewedProject.name}${stateFilter === ANY_STATE ? "" : ` in ${stateFilter}`} get. Now: ${layersText(viewedProject).toLowerCase()}.`
            : filter === "company"
              ? "The company calendar, without any project's own holidays."
              : "National holidays apply everywhere; state, office and project holidays only there."
      }
      columns={columns}
      data={rows}
      noun="holidays"
      exportName={`holidays-${year}`}
      searchPlaceholder="Search holidays"
      rowClassName={(row) => cn(row.holiday_date < today && "text-muted-foreground")}
      filters={
        <>
          <Select value={String(year)} onValueChange={(value) => setYear(Number(value))}>
            <SelectTrigger className="h-9 w-28" aria-label="Year">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[thisYear - 1, thisYear, thisYear + 1].map((option) => (
                <SelectItem key={option} value={String(option)}>
                  {option}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {isHr && (
            <Select value={filter} onValueChange={setFilter}>
              <SelectTrigger className="h-9 w-48" aria-label="Whose holidays">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {hasEmployee && <SelectItem value="mine">My holidays</SelectItem>}
                <SelectItem value="all">Every calendar</SelectItem>
                {projectCalendars.length > 0 && <SelectItem value="company">Company calendar</SelectItem>}
                {projectCalendars.map((calendar) => (
                  <SelectItem key={calendar.project_id} value={`${PROJECT_FILTER}${calendar.project_id}`}>
                    {calendar.name} calendar
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          {isHr && filter !== "mine" && states.length > 0 && (
            <Select value={stateFilter} onValueChange={setStateFilter}>
              <SelectTrigger className="h-9 w-40" aria-label="State">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ANY_STATE}>Every state</SelectItem>
                {states.map((state) => (
                  <SelectItem key={state} value={state}>
                    {state}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </>
      }
      actions={
        hasEmployee &&
        quota > 0 && (
          <Badge variant={chosen >= quota ? "secondary" : "accent"}>
            {chosen} of {quota} optional holidays chosen
          </Badge>
        )
      }
      isLoading={isLoading}
      empty={{
        icon: PartyPopper,
        title: `No holidays published for ${year}`,
        description: "HR adds them from the state gazette notification, in Setup.",
      }}
    />
  );
}
