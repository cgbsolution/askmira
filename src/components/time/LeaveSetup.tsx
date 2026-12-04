"use client";

import type { ColumnDef } from "@tanstack/react-table";
import {
  CalendarPlus,
  Copy,
  Loader2,
  Lock,
  MoreHorizontal,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Trash2,
} from "lucide-react";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { DataTable } from "@/components/common/data-table/DataTable";
import { DatePicker } from "@/components/common/DatePicker";
import { FormField } from "@/components/common/FormField";
import { holidayScopeLabel } from "@/components/time/HolidayList";
import {
  ALL_CALENDARS,
  COMPANY_CALENDAR,
  CopyHolidaysDialog,
  layersText,
  NoLocationNotice,
  ProjectCalendarCard,
} from "@/components/time/ProjectHolidayCalendar";
import { useAuth } from "@/context/AuthContext";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ApiError, del, get, patch, post, put } from "@/lib/api";
import type {
  CompOffYearEnd,
  AccrualFrequency,
  AccrualRun,
  Holiday,
  HolidayCalendar,
  HolidayLock,
  HolidayScope,
  LeavePolicy,
  LeaveSettings,
  LeaveType,
  YearEndRun,
} from "@/lib/types";
import { formatDay, formatDays, parseISODate, toISODate } from "@/lib/utils";

interface LocationOption {
  id: string;
  name: string;
  state_code: string;
  legal_entity_id?: string;
}

interface EntityOption {
  id: string;
  name: string;
  is_active: boolean;
}

/** A holiday for every legal entity of the workspace. */
const ALL_ENTITIES = "__all_entities";

/** What HR may still do with a holiday on a day already over. */
const BACK_DATED_NOTE =
  "A past day can still get a holiday, or lose one, until it is locked for payroll; its attendance is then worked out again.";

const FREQUENCY_LABEL: Record<AccrualFrequency, string> = {
  monthly: "Monthly",
  quarterly: "Quarterly",
  annual: "Yearly, up front",
  on_joining: "Whole quota on eligibility",
};

const EVERYWHERE = "__everywhere__";
const ANY_STATE = "__any_state";
const EVERYONE = "__everyone__";

const GENDER_LABEL: Record<"female" | "male", string> = { female: "Women", male: "Men" };

function errorText(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.detail : fallback;
}

/**
 * HR's leave configuration: types, policies, holidays, settings and the
 * year-end close.
 *
 * Policies are versioned: a change from a date is a new version, and the
 * server closes the old one the day before, so last year's balance keeps
 * reading last year's quota. A correction edits the version in place, for the
 * whole period it covers — which is what a typo fix means.
 */
export function LeaveSetup({ onChanged, version }: { onChanged: () => void; version: number }) {
  const thisYear = new Date().getFullYear();
  const [types, setTypes] = useState<LeaveType[]>([]);
  const [policies, setPolicies] = useState<LeavePolicy[]>([]);
  const [locations, setLocations] = useState<LocationOption[]>([]);
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [entities, setEntities] = useState<EntityOption[]>([]);
  const [settings, setSettings] = useState<LeaveSettings | null>(null);
  const [holidayYear, setHolidayYear] = useState(thisYear);
  const [calendars, setCalendars] = useState<HolidayCalendar[]>([]);
  /** Every calendar, the company's, or a project id. */
  const [calendarFilter, setCalendarFilter] = useState(ALL_CALENDARS);
  /** One state's holidays (with the national ones), on whichever calendar is shown. */
  const [stateFilter, setStateFilter] = useState(ANY_STATE);
  const [copyingTo, setCopyingTo] = useState<HolidayCalendar | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [editingType, setEditingType] = useState<LeaveType | "new" | null>(null);
  const [editingPolicy, setEditingPolicy] = useState<LeavePolicy | "new" | null>(null);
  const [editingHoliday, setEditingHoliday] = useState<Holiday | "new" | null>(null);
  const [removingHoliday, setRemovingHoliday] = useState<Holiday | null>(null);
  const [withdrawingPolicy, setWithdrawingPolicy] = useState<LeavePolicy | null>(null);
  const [closingYear, setClosingYear] = useState(false);
  const [isRunning, setIsRunning] = useState(false);

  // Filters and saves can start a load before the last one is back: only the
  // newest is shown, so an older answer never replaces a newer one.
  const latestLoad = useRef(0);

  const load = useCallback(async () => {
    const thisLoad = ++latestLoad.current;
    setIsLoading(true);
    const which =
      calendarFilter === ALL_CALENDARS
        ? "scope=all"
        : calendarFilter === COMPANY_CALENDAR
          ? "scope=company"
          : `project_id=${calendarFilter}`;
    const where = stateFilter === ANY_STATE ? "" : `&state_code=${stateFilter}`;
    try {
      const [typeRows, policyRows, locationRows, holidayRows, settingsRow, entityRows, calendarRows] =
        await Promise.all([
          get<LeaveType[]>("/leave/types?include_inactive=true"),
          get<LeavePolicy[]>("/leave/policies"),
          get<LocationOption[]>("/org/locations"),
          get<Holiday[]>(`/leave/holidays?year=${holidayYear}&${which}${where}`),
          get<LeaveSettings>("/leave/settings"),
          get<EntityOption[]>("/org/legal-entities"),
          get<HolidayCalendar[]>(`/leave/holiday-calendars?year=${holidayYear}`),
        ]);
      if (thisLoad !== latestLoad.current) return;
      setTypes(typeRows);
      setPolicies(policyRows);
      setLocations(locationRows);
      setEntities(entityRows);
      setHolidays(holidayRows);
      setSettings(settingsRow);
      setCalendars(calendarRows);
    } catch (error) {
      if (thisLoad !== latestLoad.current) return;
      toast.error(errorText(error, "Could not load leave setup."));
    } finally {
      if (thisLoad === latestLoad.current) setIsLoading(false);
    }
  }, [holidayYear, calendarFilter, stateFilter]);

  useEffect(() => {
    void load();
  }, [load, version]);

  // Holiday and Week off need no balance, so no policy covers them.
  const activeTypes = useMemo(
    () => types.filter((type) => type.is_active && !type.marks_day_as),
    [types],
  );
  const typeName = (id: string) => types.find((type) => type.id === id)?.name ?? "—";
  const locationName = (id: string | null) =>
    id ? (locations.find((location) => location.id === id)?.name ?? "—") : "Everywhere";

  const projectCalendars = useMemo(
    () => calendars.filter((calendar) => calendar.project_id),
    [calendars],
  );
  const viewedProject =
    projectCalendars.find((calendar) => calendar.project_id === calendarFilter) ?? null;
  const companyCalendar = calendars.find((calendar) => !calendar.project_id) ?? null;
  const officeStates = useMemo(
    () => Array.from(new Set(locations.map((location) => location.state_code))).sort(),
    [locations],
  );
  const inState = stateFilter === ANY_STATE ? "" : ` in ${stateFilter}`;

  // A project not listed for the year picked (closed, nobody on it): back to every calendar.
  useEffect(() => {
    if (
      !isLoading &&
      calendarFilter !== ALL_CALENDARS &&
      calendarFilter !== COMPANY_CALENDAR &&
      !viewedProject
    ) {
      setCalendarFilter(ALL_CALENDARS);
    }
  }, [isLoading, calendarFilter, viewedProject]);

  const holidayColumns: ColumnDef<Holiday>[] = [
    {
      accessorKey: "holiday_date",
      header: "Date",
      meta: {
        cellClassName: "whitespace-nowrap tabular-nums",
        text: (row) => formatDay(row.holiday_date, true),
      },
      cell: ({ row }) => formatDay(row.original.holiday_date, true),
    },
    {
      accessorKey: "name",
      header: "Holiday",
      meta: { text: (row) => (row.is_optional ? `${row.name} · Optional` : row.name) },
      cell: ({ row }) => (
        <>
          <span className="font-medium text-foreground">{row.original.name}</span>
          {row.original.is_optional && (
            <Badge variant="outline" className="ml-2">
              Optional
            </Badge>
          )}
        </>
      ),
    },
    ...(projectCalendars.length > 0 && calendarFilter !== COMPANY_CALENDAR
      ? [
          {
            id: "calendar",
            header: "Calendar",
            accessorFn: (holiday: Holiday) => holiday.project_name ?? "Company",
            meta: { filter: calendarFilter === ALL_CALENDARS },
            cell: ({ row }) =>
              row.original.project_id ? (
                <Badge variant="secondary">{row.original.project_name}</Badge>
              ) : (
                <span className="text-muted-foreground">Company</span>
              ),
          } satisfies ColumnDef<Holiday>,
        ]
      : []),
    {
      id: "applies_to",
      header: "Applies to",
      accessorFn: (holiday) =>
        holiday.scope === "location"
          ? `${holidayScopeLabel(holiday)} (office)`
          : holiday.scope === "state"
            ? `${holidayScopeLabel(holiday)} (state)`
            : holiday.project_id
              ? "Everyone on it"
              : "National",
      meta: { cellClassName: "text-muted-foreground" },
    },
    ...(entities.length > 1
      ? [
          {
            id: "company",
            header: "Company",
            accessorFn: (holiday: Holiday) => holiday.legal_entity_name ?? "All companies",
            meta: { cellClassName: "text-muted-foreground", filter: true },
          } satisfies ColumnDef<Holiday>,
        ]
      : []),
    {
      id: "pay",
      header: "Pay",
      accessorFn: (holiday) => (holiday.is_paid === false ? "Unpaid" : "Paid"),
      cell: ({ row }) =>
        row.original.is_paid === false ? (
          <Badge variant="warning">Unpaid</Badge>
        ) : (
          <span className="text-muted-foreground">Paid</span>
        ),
    },
    {
      id: "actions",
      header: "",
      enableHiding: false,
      meta: { className: "w-12 text-right", text: false },
      cell: ({ row }) =>
        // A day locked for payroll, or in a month whose payroll is approved, is
        // final; any other holiday, a past one included, can still change.
        row.original.locked ? (
          <span
            className="inline-flex size-8 items-center justify-center text-muted-foreground"
            title="Locked for payroll: this day's attendance and pay are final."
            aria-label={`${row.original.name} is locked for payroll`}
          >
            <Lock className="size-4" />
          </span>
        ) : (
        // On a project's calendar only its own are changed here; a company
        // holiday is changed on the company calendar, for everyone it covers.
        (!viewedProject || row.original.project_id === viewedProject.project_id) && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Actions for ${row.original.name}`}
              >
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => setEditingHoliday(row.original)}>
                <Pencil /> Edit
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setRemovingHoliday(row.original)}>
                <Trash2 /> Remove
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )),
    },
  ];

  const changed = () => {
    setEditingType(null);
    setEditingPolicy(null);
    setEditingHoliday(null);
    void load();
    onChanged();
  };

  const runAccruals = async () => {
    setIsRunning(true);
    try {
      const result = await post<AccrualRun>("/leave/accruals/run");
      toast.success(`Accruals posted for ${result.year}`, {
        description: `${result.balances_updated} balances brought up to ${formatDay(result.as_of, true)}.`,
      });
      onChanged();
    } catch (error) {
      toast.error(errorText(error, "Could not post accruals."));
    } finally {
      setIsRunning(false);
    }
  };

  const setTypeActive = async (type: LeaveType, active: boolean) => {
    try {
      await post(`/leave/types/${type.id}/${active ? "activate" : "deactivate"}`);
      toast.success(`${type.name} ${active ? "offered again" : "withdrawn"}`);
      changed();
    } catch (error) {
      toast.error(errorText(error, "Could not change the leave type."));
    }
  };

  return (
    // minmax(0, 1fr): a wide table scrolls inside its card instead of widening the page.
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <SettingsCard
        settings={settings}
        onSaved={changed}
        onCloseYear={() => setClosingYear(true)}
        lastYear={thisYear - 1}
      />

      <Card tier="tier1">
        <CardHeader>
          <CardTitle>Leave types</CardTitle>
          <CardDescription>The kinds of leave people can request.</CardDescription>
          <CardAction>
            <Button size="sm" onClick={() => setEditingType("new")}>
              <Plus /> Add type
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-5">Name</TableHead>
                <TableHead>Code</TableHead>
                <TableHead>Rules</TableHead>
                <TableHead className="w-12 pr-5" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {types.map((type) => (
                <TableRow key={type.id}>
                  <TableCell className="pl-5 font-medium text-foreground">
                    {type.name}
                    {!type.is_active && (
                      <Badge variant="muted" className="ml-2">
                        Withdrawn
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="font-mono text-muted-foreground">{type.code}</TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      <Badge variant={type.is_paid ? "success" : "muted"}>
                        {type.is_paid ? "Paid" : "Unpaid (loss of pay)"}
                      </Badge>
                      {type.marks_day_as && (
                        <Badge variant="accent">
                          {type.marks_day_as === "holiday" ? "Marks the day Holiday" : "Marks the day Week off"}{" "}
                          · no balance
                        </Badge>
                      )}
                      {type.allows_half_day && <Badge variant="outline">Half days</Badge>}
                      {type.requires_document && <Badge variant="outline">Document needed</Badge>}
                      {type.is_statutory && <Badge variant="secondary">Statutory</Badge>}
                      {type.is_comp_off && <Badge variant="accent">Comp-off</Badge>}
                    </div>
                  </TableCell>
                  <TableCell className="pr-5 text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${type.name}`}>
                          <MoreHorizontal />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onSelect={() => setEditingType(type)}>
                          <Pencil /> Edit
                        </DropdownMenuItem>
                        {type.is_active ? (
                          !type.is_statutory && (
                            <DropdownMenuItem onSelect={() => void setTypeActive(type, false)}>
                              <Trash2 /> Withdraw
                            </DropdownMenuItem>
                          )
                        ) : (
                          <DropdownMenuItem onSelect={() => void setTypeActive(type, true)}>
                            <RefreshCw /> Offer again
                          </DropdownMenuItem>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card tier="tier1">
        <CardHeader>
          <CardTitle>Policies</CardTitle>
          <CardDescription>
            Quota and rules per leave type. The most specific policy for a person&apos;s
            location and grade applies.
          </CardDescription>
          <CardAction className="flex gap-2">
            <Button variant="outline" size="sm" disabled={isRunning} onClick={() => void runAccruals()}>
              {isRunning ? <Loader2 className="animate-spin" /> : <RefreshCw />}
              Post accruals
            </Button>
            <Button size="sm" disabled={activeTypes.length === 0} onClick={() => setEditingPolicy("new")}>
              <Plus /> Add policy
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="space-y-2 p-5">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : policies.length === 0 ? (
            <p className="px-5 pb-2 text-sm text-muted-foreground">
              No policies yet. Nobody has a balance until one exists.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-5">Policy</TableHead>
                  <TableHead>Applies to</TableHead>
                  <TableHead className="text-right">Days / year</TableHead>
                  <TableHead>Accrual</TableHead>
                  <TableHead className="text-right">Carry forward</TableHead>
                  <TableHead className="text-right">Notice</TableHead>
                  <TableHead>In force</TableHead>
                  <TableHead className="w-12 pr-5" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {policies.map((policy) => (
                  <TableRow key={policy.id}>
                    <TableCell className="pl-5">
                      <p className="font-medium text-foreground">{policy.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {typeName(policy.leave_type_id)}
                        {policy.applies_to_gender && ` · ${GENDER_LABEL[policy.applies_to_gender].toLowerCase()} only`}
                        {policy.sandwich_weekends_holidays && " · sandwich rule"}
                      </p>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {locationName(policy.location_id)}
                      {policy.grade && ` · grade ${policy.grade}`}
                    </TableCell>
                    <TableCell className="text-right font-mono">
                      {formatDays(policy.annual_quota_days)}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {FREQUENCY_LABEL[policy.accrual_frequency]}
                    </TableCell>
                    <TableCell className="text-right font-mono">
                      {formatDays(policy.max_carry_forward_days)}
                    </TableCell>
                    <TableCell className="text-right font-mono">
                      {policy.min_notice_days}d
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-muted-foreground">
                      {formatDay(policy.effective_from, true)}
                      {policy.effective_to ? ` – ${formatDay(policy.effective_to, true)}` : " onwards"}
                    </TableCell>
                    <TableCell className="pr-5 text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${policy.name}`}>
                            <MoreHorizontal />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onSelect={() => setEditingPolicy(policy)}>
                            <Pencil /> Edit or new version
                          </DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => setWithdrawingPolicy(policy)}>
                            <Trash2 /> Withdraw
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {viewedProject ? (
        <ProjectCalendarCard
          calendar={viewedProject}
          year={holidayYear}
          onChanged={(saved) => {
            setCalendars((rows) =>
              rows.map((row) => (row.project_id === saved.project_id ? saved : row)),
            );
            changed();
          }}
        />
      ) : (
        <NoLocationNotice count={companyCalendar?.without_location ?? 0} />
      )}

      <DataTable
        tier="tier1"
        title={viewedProject ? `Holidays · ${viewedProject.name}` : "Holidays"}
        description={
          viewedProject
            ? `What the people on ${viewedProject.name}${inState} get. Now: ${layersText(viewedProject).toLowerCase()}. Company holidays are changed on the company calendar.`
            : calendarFilter === COMPANY_CALENDAR
              ? `The company calendar: everyone gets the national ones and their state's, unless their project has switched them off. ${BACK_DATED_NOTE}`
              : projectCalendars.length > 0
                ? `The company calendar and each project's. National, state, single-office, one-company or one-project holidays, paid or unpaid. ${BACK_DATED_NOTE}`
                : `National, state, single-office or one-company holidays, paid or unpaid. ${BACK_DATED_NOTE}`
        }
        columns={holidayColumns}
        data={holidays}
        noun="holidays"
        exportName={`holiday-calendar-${holidayYear}${viewedProject ? `-${viewedProject.code ?? "project"}` : ""}`}
        searchPlaceholder="Search holidays"
        isLoading={isLoading}
        filters={
          <>
            <Select value={String(holidayYear)} onValueChange={(value) => setHolidayYear(Number(value))}>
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
            {projectCalendars.length > 0 && (
              <Select value={calendarFilter} onValueChange={setCalendarFilter}>
                <SelectTrigger className="h-9 w-56" aria-label="Calendar">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL_CALENDARS}>Every calendar</SelectItem>
                  <SelectItem value={COMPANY_CALENDAR}>Company calendar</SelectItem>
                  {projectCalendars.map((calendar) => (
                    <SelectItem key={calendar.project_id} value={calendar.project_id!}>
                      {calendar.name}
                      {!calendar.active ? " (closed)" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            {officeStates.length > 0 && (
              <Select value={stateFilter} onValueChange={setStateFilter}>
                <SelectTrigger className="h-9 w-40" aria-label="State">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ANY_STATE}>Every state</SelectItem>
                  {officeStates.map((state) => (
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
          <>
            {viewedProject && (
              <Button variant="outline" size="sm" onClick={() => setCopyingTo(viewedProject)}>
                <Copy /> Copy holidays
              </Button>
            )}
            <Button size="sm" onClick={() => setEditingHoliday("new")}>
              <CalendarPlus /> Add holiday
            </Button>
          </>
        }
        empty={{
          icon: CalendarPlus,
          title: viewedProject
            ? `No holidays for ${viewedProject.name}${inState} in ${holidayYear}`
            : `No holidays${inState} for ${holidayYear} yet`,
          description: viewedProject
            ? "Switch its holidays on above, add the client's, or copy them from another calendar."
            : "Add them from the state gazette notification.",
        }}
      />

      <LeaveTypeDialog
        editing={editingType}
        onClose={() => setEditingType(null)}
        onSaved={changed}
      />
      <PolicyDialog
        editing={editingPolicy}
        leaveTypes={activeTypes}
        locations={locations}
        onClose={() => setEditingPolicy(null)}
        onSaved={changed}
      />
      <HolidayDialog
        editing={editingHoliday}
        locations={locations}
        entities={entities}
        calendars={projectCalendars}
        defaultProjectId={viewedProject?.project_id ?? null}
        onClose={() => setEditingHoliday(null)}
        onSaved={changed}
      />
      <CopyHolidaysDialog
        target={copyingTo}
        calendars={projectCalendars}
        year={holidayYear}
        onClose={() => setCopyingTo(null)}
        onCopied={() => {
          setCopyingTo(null);
          changed();
        }}
      />
      <ConfirmDialog
        open={removingHoliday !== null}
        onOpenChange={(open) => !open && setRemovingHoliday(null)}
        title={`Remove ${removingHoliday?.name ?? "this holiday"}?`}
        description="Anyone who chose it as an optional holiday loses the choice. The removal is audited."
        confirmLabel="Remove holiday"
        destructive
        onConfirm={async () => {
          if (!removingHoliday) return;
          try {
            await del(`/leave/holidays/${removingHoliday.id}`);
            toast.success(`${removingHoliday.name} removed`);
            setRemovingHoliday(null);
            changed();
          } catch (error) {
            toast.error(errorText(error, "Could not remove the holiday."));
            throw error;
          }
        }}
      />
      <ConfirmDialog
        open={withdrawingPolicy !== null}
        onOpenChange={(open) => !open && setWithdrawingPolicy(null)}
        title={`Withdraw ${withdrawingPolicy?.name ?? "this policy"}?`}
        description="People it covers stop accruing under it. To change the rules from a date instead, add a new version."
        confirmLabel="Withdraw policy"
        destructive
        onConfirm={async () => {
          if (!withdrawingPolicy) return;
          try {
            await post(`/leave/policies/${withdrawingPolicy.id}/deactivate`);
            toast.success(`${withdrawingPolicy.name} withdrawn`);
            setWithdrawingPolicy(null);
            changed();
          } catch (error) {
            toast.error(errorText(error, "Could not withdraw the policy."));
            throw error;
          }
        }}
      />
      <ConfirmDialog
        open={closingYear}
        onOpenChange={setClosingYear}
        title={`Close the ${thisYear - 1} leave year?`}
        description={`Each balance carries into ${thisYear} up to its policy's carry-forward limit; the rest lapses. The scheduler does this on 1 January; balances already closed are left alone.`}
        confirmLabel={`Close ${thisYear - 1}`}
        onConfirm={async () => {
          try {
            const result = await post<YearEndRun>(`/leave/year-end/${thisYear - 1}`);
            toast.success(`${result.year} closed`, {
              description: `${result.balances_closed} balance(s): ${formatDays(result.days_carried)} days carried, ${formatDays(result.days_lapsed)} lapsed${result.already_closed ? `; ${result.already_closed} were already closed` : ""}.`,
            });
            onChanged();
          } catch (error) {
            toast.error(errorText(error, "Could not close the year."));
            throw error;
          }
        }}
      />
    </div>
  );
}

function SettingsCard({
  settings,
  lastYear,
  onSaved,
  onCloseYear,
}: {
  settings: LeaveSettings | null;
  lastYear: number;
  onSaved: () => void;
  onCloseYear: () => void;
}) {
  const { hasRole } = useAuth();
  // Whether people keep or lose comp-off they earned is the admin's call.
  const isAdmin = hasRole("admin");
  const [quota, setQuota] = useState("");
  const [expiry, setExpiry] = useState("");
  const [yearEnd, setYearEnd] = useState<CompOffYearEnd>("carry_forward");
  const [probation, setProbation] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (settings) {
      setQuota(String(settings.optional_holiday_quota));
      setExpiry(String(settings.comp_off_expiry_days));
      setYearEnd(settings.comp_off_year_end);
      setProbation(String(settings.probation_months));
    }
  }, [settings]);

  const valid =
    /^\d{1,2}$/.test(quota) &&
    Number(quota) <= 30 &&
    /^\d{1,3}$/.test(expiry) &&
    Number(expiry) >= 1 &&
    Number(expiry) <= 365 &&
    /^\d{1,2}$/.test(probation) &&
    Number(probation) <= 24;
  const dirty =
    settings !== null &&
    (quota !== String(settings.optional_holiday_quota) ||
      expiry !== String(settings.comp_off_expiry_days) ||
      yearEnd !== settings.comp_off_year_end ||
      probation !== String(settings.probation_months));

  const save = async () => {
    setIsSaving(true);
    try {
      await put<LeaveSettings>("/leave/settings", {
        optional_holiday_quota: Number(quota),
        comp_off_expiry_days: Number(expiry),
        ...(isAdmin ? { comp_off_year_end: yearEnd, probation_months: Number(probation) } : {}),
      });
      toast.success("Leave settings saved");
      onSaved();
    } catch (error) {
      toast.error(errorText(error, "Could not save the settings."));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Card tier="tier1">
      <CardHeader>
        <CardTitle>Leave settings</CardTitle>
        <CardDescription>
          Workspace-wide rules. Comp-off credits go to{" "}
          {settings?.comp_off_leave_type_name
            ? `${settings.comp_off_leave_type_name}`
            : "the type marked as comp-off (none yet — edit a leave type to mark one)"}
          .
        </CardDescription>
        <CardAction className="flex gap-2">
          <Button variant="outline" size="sm" onClick={onCloseYear}>
            Close {lastYear}
          </Button>
          <Button size="sm" disabled={!valid || !dirty || isSaving} onClick={() => void save()}>
            {isSaving ? <Loader2 className="animate-spin" /> : <Save />}
            Save
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="grid gap-4 sm:grid-cols-2">
        <FormField
          htmlFor="setting-quota"
          label="Optional holidays per year"
          hint="How many optional (restricted) holidays each person may choose."
        >
          <Input
            id="setting-quota"
            inputMode="numeric"
            disabled={settings === null}
            className="font-mono"
            value={quota}
            maxLength={2}
            onChange={(event) => setQuota(event.target.value.replace(/\D/g, "").slice(0, 2))}
          />
        </FormField>
        <FormField
          htmlFor="setting-expiry"
          label="Comp-off lapses after (days)"
          hint="Counted from the day the credit is approved."
        >
          <Input
            id="setting-expiry"
            inputMode="numeric"
            disabled={settings === null}
            className="font-mono"
            value={expiry}
            maxLength={3}
            onChange={(event) => setExpiry(event.target.value.replace(/\D/g, "").slice(0, 3))}
          />
        </FormField>
        <FormField
          htmlFor="setting-comp-off-year-end"
          label="Unused comp-off at year end"
          hint={
            isAdmin
              ? yearEnd === "lapse"
                ? "Lapses on 31 December, even if its own expiry is later. A credit approved late in the year shows 31 December as its last day."
                : "Moves into the new year and lapses on its own expiry date."
              : "Only an admin changes this."
          }
        >
          <Select
            value={yearEnd}
            disabled={!isAdmin || settings === null}
            onValueChange={(value) => setYearEnd(value as CompOffYearEnd)}
          >
            <SelectTrigger id="setting-comp-off-year-end" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="carry_forward">Carry forward to the next year</SelectItem>
              <SelectItem value="lapse">Lapse on 31 December</SelectItem>
            </SelectContent>
          </Select>
        </FormField>
        <FormField
          htmlFor="setting-probation"
          label="Probation before leave (months)"
          hint={
            !isAdmin
              ? "Only an admin changes this."
              : probation === "" || Number(probation) === 0
                ? "0: new joiners earn leave from their joining date."
                : Number(probation) > 24
                  ? "At most 24 months."
                  : `New joiners earn no leave for their first ${probation} month${
                      Number(probation) === 1 ? "" : "s"
                    }, counted from the date of joining. Statutory leave is never held back.`
          }
        >
          <Input
            id="setting-probation"
            inputMode="numeric"
            disabled={!isAdmin || settings === null}
            className="font-mono"
            value={probation}
            maxLength={2}
            onChange={(event) => setProbation(event.target.value.replace(/\D/g, "").slice(0, 2))}
          />
        </FormField>
      </CardContent>
    </Card>
  );
}

function LeaveTypeDialog({
  editing,
  onClose,
  onSaved,
}: {
  editing: LeaveType | "new" | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const isNew = editing === "new";
  const existing = editing && editing !== "new" ? editing : null;
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [isPaid, setIsPaid] = useState(true);
  const [halfDay, setHalfDay] = useState(true);
  const [document, setDocument] = useState(false);
  const [statutory, setStatutory] = useState(false);
  const [compOff, setCompOff] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!editing) return;
    const source = editing === "new" ? null : editing;
    setName(source?.name ?? "");
    setCode(source?.code ?? "");
    setIsPaid(source?.is_paid ?? true);
    setHalfDay(source?.allows_half_day ?? true);
    setDocument(source?.requires_document ?? false);
    setStatutory(source?.is_statutory ?? false);
    setCompOff(source?.is_comp_off ?? false);
  }, [editing]);

  const save = async () => {
    setIsSaving(true);
    try {
      if (isNew) {
        await post("/leave/types", {
          name: name.trim(),
          code,
          is_paid: isPaid,
          allows_half_day: halfDay,
          requires_document: document,
          is_statutory: statutory,
          is_comp_off: compOff,
        });
        toast.success(`${name.trim()} added`);
      } else if (existing) {
        await patch(`/leave/types/${existing.id}`, {
          name: name.trim(),
          is_paid: isPaid,
          allows_half_day: halfDay,
          requires_document: document,
          is_comp_off: compOff,
        });
        toast.success(`${name.trim()} saved`);
      }
      onSaved();
    } catch (error) {
      toast.error(errorText(error, "Could not save the leave type."));
    } finally {
      setIsSaving(false);
    }
  };

  // Holiday and Week off stay a paid, full day off that takes no comp-off credits.
  const dayOff = Boolean(existing?.marks_day_as);
  const toggles: [string, string, string, boolean, (value: boolean) => void, boolean][] = [
    ["type-paid", "Paid leave", "Unpaid leave counts as loss of pay and has no balance.", isPaid, setIsPaid, dayOff],
    ["type-half", "Allow half days", "First or second half of a single date.", halfDay, setHalfDay, dayOff],
    ["type-doc", "Needs a document", "A medical certificate or similar must be attached.", document, setDocument, false],
    ["type-comp", "Comp-off type", "Approved comp-off claims are credited here. Only one type can be.", compOff, setCompOff, dayOff],
    ["type-statutory", "Statutory entitlement", "Maternity leave and similar. Cannot be withdrawn later.", statutory, setStatutory, !isNew],
  ];

  return (
    <Dialog open={editing !== null} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{isNew ? "Add a leave type" : `Edit ${existing?.name}`}</DialogTitle>
          <DialogDescription>
            {isNew
              ? "People can request it once a policy gives them a quota (comp-off and unpaid types need none)."
              : dayOff
                ? `Not leave: a request needs no balance, and once approved its days are marked ${existing?.marks_day_as === "holiday" ? "Holiday" : "Week off"} in attendance and paid. Its name and document rule can be changed.`
                : "The code stays fixed: balances and encashment policies are keyed on it."}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <div className="grid grid-cols-[1fr_120px] gap-3">
            <FormField htmlFor="type-name" label="Name">
              <Input id="type-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Comp Off" />
            </FormField>
            <FormField htmlFor="type-code" label="Code">
              <Input
                id="type-code"
                value={code}
                disabled={!isNew}
                onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, ""))}
                placeholder="CO"
                className="font-mono"
              />
            </FormField>
          </div>
          {toggles.map(([id, label, hint, value, setter, disabled]) => (
            <div key={id} className="flex items-center justify-between gap-3">
              <div>
                <Label htmlFor={id}>{label}</Label>
                <p className="text-xs text-muted-foreground">{hint}</p>
              </div>
              <Switch id={id} checked={value} disabled={disabled} onCheckedChange={setter} />
            </div>
          ))}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!name.trim() || !code || isSaving} onClick={() => void save()}>
            {isSaving && <Loader2 className="animate-spin" />}
            {isNew ? "Add type" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function PolicyDialog({
  editing,
  leaveTypes,
  locations,
  onClose,
  onSaved,
}: {
  editing: LeavePolicy | "new" | null;
  leaveTypes: LeaveType[];
  locations: LocationOption[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const existing = editing && editing !== "new" ? editing : null;
  const [mode, setMode] = useState<"correct" | "version">("version");
  const [leaveTypeId, setLeaveTypeId] = useState("");
  const [name, setName] = useState("");
  const [locationId, setLocationId] = useState(EVERYWHERE);
  const [grade, setGrade] = useState("");
  const [gender, setGender] = useState<string>(EVERYONE);
  const [quota, setQuota] = useState("");
  const [frequency, setFrequency] = useState<AccrualFrequency>("monthly");
  const [carry, setCarry] = useState("0");
  const [notice, setNotice] = useState("0");
  const [maxConsecutive, setMaxConsecutive] = useState("");
  const [sandwich, setSandwich] = useState(false);
  const [effectiveFrom, setEffectiveFrom] = useState(toISODate(new Date()));
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!editing) return;
    const source = editing === "new" ? null : editing;
    setMode(source ? "correct" : "version");
    setLeaveTypeId(source?.leave_type_id ?? leaveTypes[0]?.id ?? "");
    setName(source?.name ?? "");
    setLocationId(source?.location_id ?? EVERYWHERE);
    setGrade(source?.grade ?? "");
    setGender(source?.applies_to_gender ?? EVERYONE);
    setQuota(source ? source.annual_quota_days.replace(/\.00$/, "") : "");
    setFrequency(source?.accrual_frequency ?? "monthly");
    setCarry(source ? source.max_carry_forward_days.replace(/\.00$/, "") : "0");
    setNotice(String(source?.min_notice_days ?? 0));
    setMaxConsecutive(source?.max_consecutive_days ? String(source.max_consecutive_days) : "");
    setSandwich(source?.sandwich_weekends_holidays ?? false);
    setEffectiveFrom(toISODate(new Date()));
  }, [editing, leaveTypes]);

  const decimal = /^\d{1,3}(\.\d{1,2})?$/;
  const valid =
    leaveTypeId &&
    name.trim() &&
    decimal.test(quota) &&
    decimal.test(carry) &&
    /^\d+$/.test(notice) &&
    (!maxConsecutive || /^\d+$/.test(maxConsecutive));
  const population = Boolean(existing); // the leave type, location and grade are fixed on an edit

  const save = async () => {
    setIsSaving(true);
    const rules = {
      name: name.trim(),
      // Sent as strings; the API parses them as Decimal.
      annual_quota_days: quota,
      accrual_frequency: frequency,
      max_carry_forward_days: carry,
      min_notice_days: Number(notice),
      max_consecutive_days: maxConsecutive ? Number(maxConsecutive) : null,
      sandwich_weekends_holidays: sandwich,
    };
    try {
      if (existing && mode === "correct") {
        await patch(`/leave/policies/${existing.id}`, {
          ...rules,
          applies_to_gender: gender === EVERYONE ? null : gender,
        });
        toast.success(`${name.trim()} corrected`);
      } else {
        await post("/leave/policies", {
          ...rules,
          leave_type_id: leaveTypeId,
          location_id: locationId === EVERYWHERE ? null : locationId,
          grade: grade.trim() || null,
          applies_to_gender: gender === EVERYONE ? null : gender,
          effective_from: effectiveFrom,
        });
        toast.success(
          existing
            ? `New version of ${name.trim()} from ${formatDay(effectiveFrom, true)}`
            : `${name.trim()} saved`,
        );
      }
      onSaved();
    } catch (error) {
      toast.error(errorText(error, "Could not save the policy."));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={editing !== null} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{existing ? `Edit ${existing.name}` : "Add a leave policy"}</DialogTitle>
          <DialogDescription>
            {existing
              ? "Correct this version for the whole period it covers, or start a new version from a date so earlier balances keep the old rules."
              : "A policy for the same leave type and population replaces the current one from its start date."}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          {existing && (
            <FormField htmlFor="policy-mode" label="Apply the change as">
              <Select value={mode} onValueChange={(value) => setMode(value as "correct" | "version")}>
                <SelectTrigger id="policy-mode" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="correct">A correction to this version</SelectItem>
                  <SelectItem value="version">A new version from a date</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
          )}
          <div className="grid grid-cols-2 gap-3">
            <FormField htmlFor="policy-type" label="Leave type">
              <Select value={leaveTypeId} onValueChange={setLeaveTypeId} disabled={population}>
                <SelectTrigger id="policy-type" className="w-full">
                  <SelectValue placeholder="Choose" />
                </SelectTrigger>
                <SelectContent>
                  {leaveTypes.map((type) => (
                    <SelectItem key={type.id} value={type.id}>
                      {type.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
            <FormField htmlFor="policy-name" label="Policy name">
              <Input id="policy-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Earned leave — Bengaluru" />
            </FormField>
            <FormField htmlFor="policy-location" label="Location">
              <Select value={locationId} onValueChange={setLocationId} disabled={population}>
                <SelectTrigger id="policy-location" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={EVERYWHERE}>Everywhere</SelectItem>
                  {locations.map((location) => (
                    <SelectItem key={location.id} value={location.id}>
                      {location.name} ({location.state_code})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
            <FormField htmlFor="policy-grade" label="Grade" optional>
              <Input id="policy-grade" value={grade} disabled={population} onChange={(e) => setGrade(e.target.value)} placeholder="All grades" />
            </FormField>
            <FormField
              htmlFor="policy-gender"
              label="Who"
              hint="Only a recorded opposite gender excludes; undisclosed never does."
            >
              <Select
                value={gender}
                onValueChange={setGender}
                disabled={population && mode === "version"}
              >
                <SelectTrigger id="policy-gender" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={EVERYONE}>Everyone</SelectItem>
                  <SelectItem value="female">Women (e.g. maternity)</SelectItem>
                  <SelectItem value="male">Men (e.g. paternity)</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
            <FormField htmlFor="policy-quota" label="Days per year">
              <Input id="policy-quota" inputMode="decimal" value={quota} onChange={(e) => setQuota(e.target.value)} className="font-mono" placeholder="18" />
            </FormField>
            <FormField htmlFor="policy-frequency" label="Accrual">
              <Select value={frequency} onValueChange={(v) => setFrequency(v as AccrualFrequency)}>
                <SelectTrigger id="policy-frequency" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(FREQUENCY_LABEL).map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
            <FormField htmlFor="policy-carry" label="Max carry forward">
              <Input id="policy-carry" inputMode="decimal" value={carry} onChange={(e) => setCarry(e.target.value)} className="font-mono" />
            </FormField>
            <FormField htmlFor="policy-notice" label="Notice (days)">
              <Input id="policy-notice" inputMode="numeric" value={notice} onChange={(e) => setNotice(e.target.value)} className="font-mono" />
            </FormField>
            <FormField htmlFor="policy-max" label="Max in one go" optional>
              <Input id="policy-max" inputMode="numeric" value={maxConsecutive} onChange={(e) => setMaxConsecutive(e.target.value)} className="font-mono" />
            </FormField>
            {(!existing || mode === "version") && (
              <FormField htmlFor="policy-from" label="In force from">
                <DatePicker id="policy-from" value={effectiveFrom} onChange={setEffectiveFrom} />
              </FormField>
            )}
          </div>
          <div className="flex items-center justify-between gap-3">
            <div>
              <Label htmlFor="policy-sandwich">Sandwich rule</Label>
              <p className="text-xs text-muted-foreground">
                Weekly offs and holidays between two leave days count as leave (Friday to Monday is four days).
              </p>
            </div>
            <Switch id="policy-sandwich" checked={sandwich} onCheckedChange={setSandwich} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!valid || isSaving} onClick={() => void save()}>
            {isSaving && <Loader2 className="animate-spin" />}
            {existing && mode === "correct" ? "Save correction" : "Save policy"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function HolidayDialog({
  editing,
  locations,
  entities,
  calendars,
  defaultProjectId,
  onClose,
  onSaved,
}: {
  editing: Holiday | "new" | null;
  locations: LocationOption[];
  entities: EntityOption[];
  /** Projects' calendars; the company calendar is always offered. */
  calendars: HolidayCalendar[];
  /** The project calendar being looked at, for a new holiday. */
  defaultProjectId: string | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const existing = editing && editing !== "new" ? editing : null;
  const [name, setName] = useState("");
  const [date, setDate] = useState("");
  const [scope, setScope] = useState<HolidayScope>("national");
  const [stateCode, setStateCode] = useState("");
  const [locationId, setLocationId] = useState("");
  const [optional, setOptional] = useState(false);
  const [entityId, setEntityId] = useState(ALL_ENTITIES);
  const [projectId, setProjectId] = useState(COMPANY_CALENDAR);
  const [paid, setPaid] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  // A double click lands before the button re-renders disabled: one save at a time.
  const savingRef = useRef(false);
  /** Days a holiday can no longer go on: locked for payroll, or payroll approved. */
  const [locks, setLocks] = useState<HolidayLock[]>([]);

  const project =
    projectId === COMPANY_CALENDAR
      ? null
      : (calendars.find((calendar) => calendar.project_id === projectId) ?? null);
  // A project's holiday is for its people, whichever company they are with;
  // its offices are the project's company's.
  const officeEntity = project ? (project.legal_entity_id ?? ALL_ENTITIES) : entityId;

  // A past day is fine until it is final for payroll. An attendance lock holds
  // every company; an approved payroll month holds its own company only, so a
  // holiday for all companies cannot go into any company's approved month.
  useEffect(() => {
    if (!editing) return;
    let live = true;
    get<HolidayLock[]>("/leave/holiday-locks")
      .then((rows) => live && setLocks(rows))
      .catch(() => live && setLocks([]));
    return () => {
      live = false;
    };
  }, [editing]);
  const closed = useMemo(
    () =>
      locks.filter(
        (lock) =>
          lock.legal_entity_id === null || officeEntity === ALL_ENTITIES || lock.legal_entity_id === officeEntity,
      ),
    [locks, officeEntity],
  );
  const closedOn = date ? closed.find((lock) => date >= lock.start && date <= lock.end) : undefined;
  const isPast = Boolean(date) && date < toISODate(new Date());

  // Offices of the chosen company only: an office holiday cannot belong to another one.
  const offices = useMemo(
    () =>
      officeEntity === ALL_ENTITIES
        ? locations
        : locations.filter((location) => location.legal_entity_id === officeEntity),
    [locations, officeEntity],
  );

  const states = useMemo(
    () => Array.from(new Set(locations.map((location) => location.state_code))).sort(),
    [locations],
  );

  useEffect(() => {
    if (!editing) return;
    const source = editing === "new" ? null : editing;
    setName(source?.name ?? "");
    setDate(source?.holiday_date ?? "");
    setScope(source?.scope ?? "national");
    setStateCode(source?.scope === "state" ? (source.state_code ?? "") : "");
    setLocationId(source?.location_id ?? "");
    setOptional(source?.is_optional ?? false);
    setEntityId(source?.legal_entity_id ?? ALL_ENTITIES);
    setProjectId(
      source ? (source.project_id ?? COMPANY_CALENDAR) : (defaultProjectId ?? COMPANY_CALENDAR),
    );
    setPaid(source?.is_paid ?? true);
  }, [editing, defaultProjectId]);

  // Changing the company drops an office that is not one of its own.
  useEffect(() => {
    if (locationId && !offices.some((office) => office.id === locationId)) setLocationId("");
  }, [offices, locationId]);

  const valid =
    name.trim() &&
    date &&
    !closedOn &&
    (scope !== "state" || stateCode.length >= 2) &&
    (scope !== "location" || locationId);

  /** What the save did to attendance, for the toast. */
  const reworked = (saved: Holiday) =>
    saved.attendance_recomputed_for == null
      ? ""
      : `. Attendance for ${formatDay(saved.holiday_date, true)} was worked out again for ${
          saved.attendance_recomputed_for === 1 ? "1 person" : `${saved.attendance_recomputed_for} people`
        }`;

  const save = async () => {
    if (savingRef.current) return;
    savingRef.current = true;
    setIsSaving(true);
    const calendar = {
      project_id: project?.project_id ?? null,
      legal_entity_id: project || entityId === ALL_ENTITIES ? null : entityId,
    };
    const where = project ? ` to ${project.name}'s calendar` : "";
    try {
      if (existing) {
        const saved = await patch<Holiday>(`/leave/holidays/${existing.id}`, {
          name: name.trim(),
          holiday_date: date,
          scope,
          state_code: scope === "state" ? stateCode : null,
          location_id: scope === "location" ? locationId : null,
          ...calendar,
          is_optional: optional,
          is_paid: paid,
        });
        toast.success(`${name.trim()} saved${reworked(saved)}`);
      } else {
        const saved = await post<Holiday>("/leave/holidays", {
          name: name.trim(),
          holiday_date: date,
          state_code: scope === "state" ? stateCode : null,
          location_id: scope === "location" ? locationId : null,
          ...calendar,
          is_optional: optional,
          is_paid: paid,
        });
        toast.success(`${name.trim()} added${where}${reworked(saved)}`);
      }
      onSaved();
    } catch (error) {
      toast.error(errorText(error, "Could not save the holiday."));
    } finally {
      savingRef.current = false;
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={editing !== null} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{existing ? `Edit ${existing.name}` : "Add a holiday"}</DialogTitle>
          <DialogDescription>
            {project
              ? `Only the people on ${project.name} get it. A state or office holiday narrows it to those of them in that state or office.`
              : "Take dates from the state gazette notification. A state holiday applies to every office in that state; an office holiday to that office only."}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          {calendars.length > 0 && (
            <FormField
              htmlFor="holiday-calendar"
              label="Calendar"
              hint="The company calendar, or one project's — a client's holiday for the people deployed there."
            >
              <Select value={projectId} onValueChange={setProjectId}>
                <SelectTrigger id="holiday-calendar" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={COMPANY_CALENDAR}>Company calendar</SelectItem>
                  {calendars
                    .filter((calendar) => calendar.active || calendar.project_id === projectId)
                    .map((calendar) => (
                      <SelectItem key={calendar.project_id} value={calendar.project_id!}>
                        {calendar.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </FormField>
          )}
          <FormField htmlFor="holiday-name" label="Name">
            <Input id="holiday-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ugadi" />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField
              htmlFor="holiday-date"
              label="Date"
              error={
                !closedOn
                  ? null
                  : closedOn.legal_entity_id
                    ? `${closedOn.reason} (${parseISODate(closedOn.start).toLocaleDateString("en-IN", {
                        month: "long",
                        year: "numeric",
                      })}), so that month's pay is final.`
                    : `${formatDay(closedOn.start, true)} – ${formatDay(closedOn.end, true)} is locked for payroll. Unlock it under Attendance → Periods & payroll lock first.`
              }
              hint={isPast ? "A past day: attendance for it is worked out again when you save." : undefined}
            >
              <DatePicker
                id="holiday-date"
                value={date}
                unavailable={closed.map((lock) => ({ from: lock.start, to: lock.end }))}
                invalid={Boolean(closedOn)}
                onChange={setDate}
              />
            </FormField>
            <FormField htmlFor="holiday-scope" label="Applies to">
              <Select value={scope} onValueChange={(value) => setScope(value as HolidayScope)}>
                <SelectTrigger id="holiday-scope" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="national">
                    {project ? "Everyone on the project" : "Everyone (national)"}
                  </SelectItem>
                  <SelectItem value="state">One state</SelectItem>
                  <SelectItem value="location">One office</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
          </div>
          {entities.length > 1 && !project && (
            <FormField
              htmlFor="holiday-entity"
              label="Company"
              hint="One legal entity only, or every company in the workspace."
            >
              <Select value={entityId} onValueChange={setEntityId}>
                <SelectTrigger id="holiday-entity" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL_ENTITIES}>All companies</SelectItem>
                  {entities
                    .filter((entity) => entity.is_active || entity.id === entityId)
                    .map((entity) => (
                      <SelectItem key={entity.id} value={entity.id}>
                        {entity.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </FormField>
          )}
          {scope === "state" && (
            <FormField htmlFor="holiday-state" label="State" hint="States of your offices are listed; type another if needed.">
              <div className="flex gap-2">
                <Select value={states.includes(stateCode) ? stateCode : ""} onValueChange={setStateCode}>
                  <SelectTrigger className="w-full" aria-label="State of an office">
                    <SelectValue placeholder="Choose a state" />
                  </SelectTrigger>
                  <SelectContent>
                    {states.map((state) => (
                      <SelectItem key={state} value={state}>
                        {state}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Input
                  id="holiday-state"
                  value={stateCode}
                  maxLength={4}
                  onChange={(e) => setStateCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, ""))}
                  placeholder="KA"
                  className="w-20 font-mono"
                />
              </div>
            </FormField>
          )}
          {scope === "location" && (
            <FormField htmlFor="holiday-location" label="Office">
              <Select value={locationId} onValueChange={setLocationId}>
                <SelectTrigger id="holiday-location" className="w-full">
                  <SelectValue
                    placeholder={
                      offices.length === 0 ? "This company has no offices yet" : "Choose an office"
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  {offices.map((location) => (
                    <SelectItem key={location.id} value={location.id}>
                      {location.name} ({location.state_code})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
          )}
          <div className="flex items-center justify-between gap-3">
            <div>
              <Label htmlFor="holiday-optional">Optional holiday</Label>
              <p className="text-xs text-muted-foreground">
                People choose it, within the yearly quota; it is a holiday only for them.
              </p>
            </div>
            <Switch id="holiday-optional" checked={optional} onCheckedChange={setOptional} />
          </div>
          <div className="flex items-center justify-between gap-3">
            <div>
              <Label htmlFor="holiday-paid">Paid holiday</Label>
              <p className="text-xs text-muted-foreground">
                {paid
                  ? "A paid day off: nobody loses pay for it."
                  : "Unpaid: still a day off, but loss of pay unless the person works it."}
              </p>
            </div>
            <Switch id="holiday-paid" checked={paid} onCheckedChange={setPaid} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!valid || isSaving} onClick={() => void save()}>
            {isSaving && <Loader2 className="animate-spin" />}
            {existing ? "Save" : "Add holiday"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
