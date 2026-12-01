"use client";

import { Copy, Loader2 } from "lucide-react";
import React, { useEffect, useState } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { DatePicker } from "@/components/common/DatePicker";
import { FormField } from "@/components/common/FormField";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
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
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { ApiError, post, put } from "@/lib/api";
import type { HolidayCalendar, HolidayCopyResult, HolidayLayers } from "@/lib/types";
import { formatDay, toISODate } from "@/lib/utils";

/** The holiday table's calendar filter: every calendar, the company's, or a project id. */
export const ALL_CALENDARS = "__all_calendars";
export const COMPANY_CALENDAR = "__company_calendar";

function errorText(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.detail : fallback;
}

function people(count: number | null): string {
  return `${count ?? 0} ${count === 1 ? "person" : "people"}`;
}

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

/** "2 already there · 1 already passed", or "" when nothing was skipped. */
function skippedText(result: HolidayCopyResult): string {
  return [
    result.already_there > 0 && `${result.already_there} already on its calendar`,
    result.past > 0 && `${result.past} already passed`,
    result.other_company > 0 && `${result.other_company} for another company`,
  ]
    .filter(Boolean)
    .join(" · ");
}

const LAYERS: { key: keyof HolidayLayers; label: string; hint: string }[] = [
  { key: "national", label: "National holidays", hint: "The company's, the same in every state." },
  { key: "state", label: "State holidays", hint: "For the state or office each person works in." },
  { key: "own", label: "Project holidays", hint: "Added here, for this project only." },
];

/** "National, state and project holidays", or "No holidays" when every switch is off. */
export function layersText(layers: HolidayLayers): string {
  const on = [
    layers.national && "national",
    layers.state && "state",
    layers.own && "project",
  ].filter(Boolean) as string[];
  if (on.length === 0) return "No holidays";
  const words = on.length > 1 ? `${on.slice(0, -1).join(", ")} and ${on[on.length - 1]}` : on[0];
  return `${words[0].toUpperCase()}${words.slice(1)} holidays`;
}

/** Said wherever it matters: the state comes from the work location. */
export function NoLocationNotice({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <Alert variant="warning">
      <AlertDescription>
        {count === 1 ? "1 person has" : `${count} people have`} no work location, so{" "}
        {count === 1 ? "they get" : "none of them gets"} no state holidays. Set the work location on
        {count === 1 ? " their profile" : " each profile"}.
      </AlertDescription>
    </Alert>
  );
}

/**
 * Which holidays a project's people get: the company's national ones, the
 * state ones for where each person works, and the project's own. Each switch
 * starts on a date; holidays before it stay as they were, so a month already
 * worked out keeps the holidays it was paid for. All off: no holidays.
 */
export function ProjectCalendarCard({
  calendar,
  year,
  onChanged,
}: {
  calendar: HolidayCalendar;
  year: number;
  /** Given the calendar as saved, so the next change starts from it at once. */
  onChanged: (saved: HolidayCalendar) => void;
}) {
  const [wanted, setWanted] = useState<Partial<HolidayLayers> | null>(null);
  const [cancelling, setCancelling] = useState<number | null>(null);
  const now: HolidayLayers = {
    national: calendar.national,
    state: calendar.state,
    own: calendar.own,
  };
  const planned = cancelling === null ? null : calendar.upcoming[cancelling];

  return (
    <Card tier="tier1">
      <CardHeader>
        <CardTitle>{calendar.name}: which holidays its people get</CardTitle>
        <CardDescription>
          {people(calendar.headcount)} on this project. State and project decide together: each
          person gets what is switched on here for the state they work in.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="grid gap-3 md:grid-cols-3">
          {LAYERS.map((layer) => (
            <div
              key={layer.key}
              className="flex items-start justify-between gap-3 rounded-lg border border-border px-3 py-2.5"
            >
              <div>
                <Label htmlFor={`layer-${layer.key}`}>{layer.label}</Label>
                <p className="text-xs text-muted-foreground">{layer.hint}</p>
              </div>
              <Switch
                id={`layer-${layer.key}`}
                checked={now[layer.key]}
                onCheckedChange={(on) => setWanted({ [layer.key]: on })}
              />
            </div>
          ))}
        </div>
        <p className="text-sm text-muted-foreground">
          {calendar.since ? `Since ${formatDay(calendar.since, true)}: ` : "Now: "}
          <span className="font-medium text-foreground">{layersText(now)}</span>.
          {!now.own &&
            calendar.own_count > 0 &&
            ` Its own ${plural(calendar.own_count, "holiday")} are kept, off: see them under Every calendar.`}
        </p>
        {calendar.upcoming.map((change, index) => (
          <div
            key={change.effective_from}
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/60 px-3 py-2 text-sm"
          >
            <span>
              From {formatDay(change.effective_from, true)}:{" "}
              <span className="font-medium">{layersText(change)}</span>
            </span>
            <Button variant="outline" size="sm" onClick={() => setCancelling(index)}>
              Cancel change
            </Button>
          </div>
        ))}
        {calendar.state && <NoLocationNotice count={calendar.without_location} />}
      </CardContent>

      <LayersDialog
        calendar={calendar}
        now={now}
        wanted={wanted}
        year={year}
        onClose={() => setWanted(null)}
        onSaved={(saved) => {
          setWanted(null);
          onChanged(saved);
        }}
      />
      <ConfirmDialog
        open={planned !== null}
        onOpenChange={(open) => !open && setCancelling(null)}
        title="Cancel this planned change?"
        description={
          planned
            ? `${calendar.name} keeps the holidays it has before ${formatDay(planned.effective_from, true)}. Any change planned after that day is cancelled too.`
            : ""
        }
        confirmLabel="Cancel the change"
        cancelLabel="Keep it"
        onConfirm={async () => {
          if (!planned || cancelling === null) return;
          // What is in force the day before, set again from that day.
          const before = cancelling > 0 ? calendar.upcoming[cancelling - 1] : now;
          try {
            const saved = await put<HolidayCalendar>(
              `/leave/holiday-calendars/${calendar.project_id}?year=${year}`,
              {
                national: before.national,
                state: before.state,
                own: before.own,
                effective_from: planned.effective_from,
              },
            );
            toast.success("Planned change cancelled");
            setCancelling(null);
            onChanged(saved);
          } catch (error) {
            toast.error(errorText(error, "Could not cancel the change."));
            throw error;
          }
        }}
      />
    </Card>
  );
}

function LayersDialog({
  calendar,
  now,
  wanted,
  year,
  onClose,
  onSaved,
}: {
  calendar: HolidayCalendar;
  now: HolidayLayers;
  /** The switch pressed on the card; null when closed. */
  wanted: Partial<HolidayLayers> | null;
  year: number;
  onClose: () => void;
  onSaved: (saved: HolidayCalendar) => void;
}) {
  const today = toISODate(new Date());
  // Only what HR changes is sent: the rest keep what they are on the date
  // chosen, planned changes included, so no change undoes another.
  const [changes, setChanges] = useState<Partial<HolidayLayers>>({});
  const [from, setFrom] = useState(today);
  const [copy, setCopy] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!wanted) return;
    setChanges(wanted);
    setFrom(toISODate(new Date()));
    setCopy(false);
  }, [wanted]);

  const onTheDay: HolidayLayers =
    [...calendar.upcoming].reverse().find((change) => change.effective_from <= from) ?? now;
  const layers: HolidayLayers = {
    national: changes.national ?? onTheDay.national,
    state: changes.state ?? onTheDay.state,
    own: changes.own ?? onTheDay.own,
  };
  const turningOff =
    (onTheDay.national && !layers.national) || (onTheDay.state && !layers.state);
  const canCopy = turningOff && layers.own;
  const replaces = calendar.upcoming.filter((change) => from && change.effective_from >= from);

  const save = async () => {
    setIsSaving(true);
    try {
      const saved = await put<HolidayCalendar>(
        `/leave/holiday-calendars/${calendar.project_id}?year=${year}`,
        { ...changes, effective_from: from, copy_company_holidays: canCopy && copy },
      );
      const copied = saved.copied;
      toast.success(`${calendar.name}: ${layersText(layers).toLowerCase()} from ${formatDay(from, true)}`, {
        description: copied
          ? copied.copied > 0
            ? `${plural(copied.copied, "company holiday")} copied. Remove the ones the client does not give.`
            : "There were no company holidays to copy from that date."
          : undefined,
      });
      onSaved(saved);
    } catch (error) {
      toast.error(errorText(error, "Could not change the holidays."));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={wanted !== null} onOpenChange={(next) => !next && !isSaving && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Change {calendar.name}&apos;s holidays</DialogTitle>
          <DialogDescription>
            For the {people(calendar.headcount)} on it. Holidays before the date stay as they are.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          {LAYERS.map((layer) => (
            <div key={layer.key} className="flex items-center justify-between gap-3">
              <Label htmlFor={`change-${layer.key}`}>{layer.label}</Label>
              <Switch
                id={`change-${layer.key}`}
                checked={layers[layer.key]}
                onCheckedChange={(on) => setChanges((current) => ({ ...current, [layer.key]: on }))}
              />
            </div>
          ))}
          <FormField htmlFor="layers-from" label="From">
            <DatePicker id="layers-from" value={from} min={today} required onChange={setFrom} />
          </FormField>
          {canCopy && (
            <div className="flex items-center justify-between gap-3">
              <div>
                <Label htmlFor="layers-copy">Copy them to the project first</Label>
                <p className="text-xs text-muted-foreground">
                  Puts the holidays being switched off on the project&apos;s own list, so you only
                  change what the client does differently. Leave it off to simply stop them.
                </p>
              </div>
              <Switch id="layers-copy" checked={copy} onCheckedChange={setCopy} />
            </div>
          )}
          {!layers.national && !layers.state && !layers.own && (
            <Alert variant="warning">
              <AlertDescription>
                With everything off, these people get no holidays. Anyone who does not work on one
                is marked absent.
              </AlertDescription>
            </Alert>
          )}
          {replaces.length > 0 && (
            <Alert>
              <AlertDescription>
                This replaces the change planned from{" "}
                {replaces.map((change) => formatDay(change.effective_from, true)).join(", ")}.
              </AlertDescription>
            </Alert>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" disabled={isSaving} onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!from || from < today || isSaving} onClick={() => void save()}>
            {isSaving && <Loader2 className="animate-spin" />}
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Copy a year's holidays onto a project's calendar from the company calendar
 * or another project's — what the source's people get. Days already passed,
 * and days the project already has for the same place, are skipped.
 */
export function CopyHolidaysDialog({
  target,
  calendars,
  year,
  onClose,
  onCopied,
}: {
  target: HolidayCalendar | null;
  calendars: HolidayCalendar[];
  year: number;
  onClose: () => void;
  onCopied: () => void;
}) {
  const [source, setSource] = useState(COMPANY_CALENDAR);
  const [isCopying, setIsCopying] = useState(false);

  useEffect(() => {
    if (target) setSource(COMPANY_CALENDAR);
  }, [target]);

  const others = calendars.filter(
    (calendar) => calendar.project_id && calendar.project_id !== target?.project_id,
  );
  const pointless = source === COMPANY_CALENDAR && Boolean(target?.national && target.state);

  const copy = async () => {
    if (!target) return;
    setIsCopying(true);
    try {
      const result = await post<HolidayCopyResult>("/leave/holidays/copy", {
        year,
        to_project_id: target.project_id,
        from_project_id: source === COMPANY_CALENDAR ? null : source,
      });
      const skipped = skippedText(result);
      if (result.copied > 0) {
        toast.success(`${plural(result.copied, "holiday")} copied to ${target.name}`, {
          description: skipped ? `Skipped: ${skipped}.` : undefined,
        });
      } else {
        toast.info("Nothing new to copy", { description: skipped ? `Skipped: ${skipped}.` : undefined });
      }
      onCopied();
    } catch (error) {
      toast.error(errorText(error, "Could not copy the holidays."));
    } finally {
      setIsCopying(false);
    }
  };

  return (
    <Dialog open={target !== null} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Copy holidays to {target?.name}</DialogTitle>
          <DialogDescription>
            Adds {year}&apos;s holidays from another calendar to {target?.name}&apos;s. Days already
            passed, and days its calendar already has for the same place, are skipped.
          </DialogDescription>
        </DialogHeader>
        <FormField
          htmlFor="copy-from"
          label="Copy from"
          hint={
            pointless
              ? `${target?.name}'s people already get the company's holidays. Copying them helps once national or state holidays are switched off.`
              : undefined
          }
        >
          <Select value={source} onValueChange={setSource}>
            <SelectTrigger id="copy-from" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={COMPANY_CALENDAR}>Company calendar</SelectItem>
              {others.map((calendar) => (
                <SelectItem key={calendar.project_id} value={calendar.project_id!}>
                  {calendar.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={isCopying} onClick={() => void copy()}>
            {isCopying ? <Loader2 className="animate-spin" /> : <Copy />}
            Copy holidays
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
