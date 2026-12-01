"use client";

import { CalendarDays } from "lucide-react";
import React, { useMemo, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { AlternateOffWeeks, ShiftCalendarDays } from "@/lib/types/attendance";
import { cn, parseISODate, toISODate } from "@/lib/utils";

import { isPatternOff, isWeeklyOff } from "./shared";

/** What decides a shift's off days: its repeating pattern, and the dates picked over it. */
export interface OffDayRule {
  weekly_off_days: number[];
  alternate_off_weeks?: AlternateOffWeeks;
  calendar_days?: ShiftCalendarDays;
}

function daysOfMonth(month: Date): Date[] {
  const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  return Array.from(
    { length: count },
    (_, index) => new Date(month.getFullYear(), month.getMonth(), index + 1),
  );
}

const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? "" : "s"}`;

/**
 * A shift's off days, month by month, with how many working days each month
 * has ("28 working days, 2 off").
 *
 * With `onChange`, pressing a date makes it an off day, or a working day when
 * the pattern has it off; pressing it again goes back to the pattern. Without
 * it the calendar only shows them.
 */
export function OffDayCalendar({
  rule,
  onChange,
  startMonth,
  className,
}: {
  rule: OffDayRule;
  onChange?: (days: ShiftCalendarDays) => void;
  /** An ISO date in the month to open on; this month when left out. */
  startMonth?: string;
  className?: string;
}) {
  const [month, setMonth] = useState(() => {
    const day = startMonth ? parseISODate(startMonth) : new Date();
    return new Date(day.getFullYear(), day.getMonth(), 1);
  });
  const picked = useMemo(() => rule.calendar_days ?? {}, [rule.calendar_days]);
  const days = daysOfMonth(month);
  const off = days.filter((day) => isWeeklyOff(rule, day));
  const changed = days.filter((day) => {
    const choice = picked[toISODate(day)];
    return choice !== undefined && (choice === "off") !== isPatternOff(rule, day);
  });
  const monthName = new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric" }).format(
    month,
  );

  const toggle = (day: Date) => {
    if (!onChange) return;
    const iso = toISODate(day);
    const wantOff = !isWeeklyOff(rule, day);
    const next = { ...picked };
    if (wantOff === isPatternOff(rule, day)) delete next[iso];
    else next[iso] = wantOff ? "off" : "working";
    onChange(next);
  };

  const clearMonth = () => {
    if (!onChange) return;
    const inMonth = new Set(days.map(toISODate));
    onChange(Object.fromEntries(Object.entries(picked).filter(([iso]) => !inMonth.has(iso))));
  };

  return (
    <div className={cn("grid justify-items-center gap-2", className)}>
      <Calendar
        mode="multiple"
        weekStartsOn={1}
        showOutsideDays={false}
        month={month}
        onMonthChange={setMonth}
        selected={off}
        // Always controlled: a view-only calendar must not select anything itself.
        onSelect={(_, day) => toggle(day)}
        modifiers={{ changed }}
        modifiersClassNames={{
          changed: "[&>button]:ring-2 [&>button]:ring-ring [&>button]:ring-offset-1",
        }}
        className={cn("rounded-md border", !onChange && "[&_[role=gridcell]]:pointer-events-none")}
      />
      <p className="text-center text-sm" aria-live="polite">
        <span className="font-medium">{monthName}:</span>{" "}
        {plural(days.length - off.length, "working day")}, {plural(off.length, "off day")}
      </p>
      {off.length === 0 && (
        <Badge variant="warning">No off days in {monthName.split(" ")[0]} yet</Badge>
      )}
      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span className="size-3 rounded-sm bg-primary" /> Off
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-3 rounded-sm ring-2 ring-ring" /> Picked by date
        </span>
        {onChange && changed.length > 0 && (
          <Button type="button" variant="link" size="sm" className="h-auto p-0 text-xs" onClick={clearMonth}>
            Clear this month&apos;s picks
          </Button>
        )}
      </div>
    </div>
  );
}

/** "See the off days": a shift's calendar in a popover, beside a place to choose the shift. */
export function OffDayPreview({ rule, startMonth }: { rule: OffDayRule; startMonth?: string }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" variant="link" size="sm" className="h-auto justify-start gap-1.5 p-0">
          <CalendarDays /> See the off days
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-3" align="start">
        {/* Opened again for another joining month, it starts there. */}
        <OffDayCalendar key={startMonth ?? ""} rule={rule} startMonth={startMonth} />
      </PopoverContent>
    </Popover>
  );
}
