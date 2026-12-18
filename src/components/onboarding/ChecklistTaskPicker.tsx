"use client";

import { Ticket } from "lucide-react";

import { ItItemsEditor, splitItems, takesItems } from "@/components/common/ItItemsEditor";
import { OWNER_LABELS, pluralCount } from "@/components/onboarding/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/context/AuthContext";
import type { OnboardingOwnerType, OnboardingTemplateTask } from "@/lib/types/onboarding";

interface ChecklistTaskPickerProps {
  /** The chosen checklist's tasks, in its order. */
  tasks: OnboardingTemplateTask[];
  /** Ids of the tasks unticked for this joiner. */
  skipped: string[];
  onChange: (skipped: string[]) => void;
  /** What IT hands over, per IT equipment task (template task id). */
  items?: Record<string, string[]>;
  onItemsChange?: (items: Record<string, string[]>) => void;
  idPrefix?: string;
}

/** What a new joiner is usually handed: offered one click each. */
export const JOINER_ITEM_SUGGESTIONS = ["Laptop", "Charger", "Mouse", "Headset", "ID card"];
/** Listed to start with on a laptop task the checklist gives no items for. */
export const JOINER_DEFAULT_ITEMS = ["Laptop", "Charger"];

/** Starting item lists for a checklist's IT equipment tasks: the checklist's own list. */
export function defaultJoinerItems(tasks: OnboardingTemplateTask[]): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const task of tasks) {
    if (task.owner_type !== "it" || !takesItems(task.title)) continue;
    const listed = splitItems(task.description).items;
    out[task.id] = listed.length > 0 ? listed : [...JOINER_DEFAULT_ITEMS];
  }
  return out;
}

/** The item lists to send: ticked IT tasks with something listed. */
export function itemsToSend(
  tasks: OnboardingTemplateTask[],
  skipped: string[],
  items: Record<string, string[]>,
): Record<string, string[]> | undefined {
  const out: Record<string, string[]> = {};
  for (const task of tasks) {
    const listed = items[task.id];
    if (task.owner_type === "it" && !skipped.includes(task.id) && listed?.length) out[task.id] = listed;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

/** The order the owners' groups are shown in: the joiner's own work first. */
const OWNER_ORDER: OnboardingOwnerType[] = ["new_joiner", "hr", "it", "finance", "manager", "buddy"];

/** A checklist's tasks in its order, grouped by who does them; empty owners left out. */
export function groupByOwner(
  tasks: OnboardingTemplateTask[],
): { owner: OnboardingOwnerType; tasks: OnboardingTemplateTask[] }[] {
  const ordered = [...tasks].sort((a, b) => a.sort_order - b.sort_order);
  return OWNER_ORDER.map((owner) => ({
    owner,
    tasks: ordered.filter((task) => task.owner_type === owner),
  })).filter((group) => group.tasks.length > 0);
}

export function dueLabel(days: number): string {
  if (days === 0) return "on joining day";
  const n = Math.abs(days);
  return days < 0
    ? `${pluralCount(n, "day")} before joining`
    : `${pluralCount(n, "day")} after joining`;
}

/**
 * The checklist's tasks grouped by who does them (New joiner, HR, IT…), with a
 * tick each, all ticked to start with. A group's own tick turns all of its tasks
 * on or off. HR unticks what does not apply to this joiner (a laptop for a
 * rehire who has one, a fresher's previous-employment documents); only ticked
 * tasks go on their plan. With CGB Helpdesk linked, each ticked IT task becomes
 * its own helpdesk ticket.
 */
export function ChecklistTaskPicker({
  tasks,
  skipped,
  onChange,
  items,
  onItemsChange,
  idPrefix = "checklist-task",
}: ChecklistTaskPickerProps) {
  const { tenant } = useAuth();
  const helpdesk = Boolean(tenant?.linked_products?.helpdesk);
  const ordered = [...tasks].sort((a, b) => a.sort_order - b.sort_order);
  const left = new Set(skipped);
  const kept = ordered.filter((task) => !left.has(task.id)).length;
  const tickets = ordered.filter((task) => task.owner_type === "it" && !left.has(task.id)).length;
  const groups = groupByOwner(ordered);

  const save = (next: Set<string>) =>
    onChange(ordered.filter((task) => next.has(task.id)).map((task) => task.id));

  const toggle = (ids: string[], on: boolean) => {
    const next = new Set(left);
    for (const id of ids) {
      if (on) next.delete(id);
      else next.add(id);
    }
    save(next);
  };

  return (
    <div className="grid gap-3 rounded-xl border p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="grid gap-1">
          <p className="text-sm font-medium">Tasks for this joiner</p>
          <p className="text-xs text-muted-foreground">
            Untick what does not apply. {pluralCount(kept, "task")} of {ordered.length} will be on
            their checklist
            {helpdesk && tickets > 0
              ? `; ${pluralCount(tickets, "IT task")} each become a CGB Helpdesk ticket.`
              : "."}
          </p>
        </div>
        {skipped.length > 0 && (
          <Button type="button" variant="ghost" size="sm" onClick={() => onChange([])}>
            Tick all
          </Button>
        )}
      </div>

      <div className="grid gap-3">
        {groups.map((group) => {
          const groupId = `${idPrefix}-owner-${group.owner}`;
          const ids = group.tasks.map((task) => task.id);
          const on = ids.filter((id) => !left.has(id)).length;
          const state = on === ids.length ? true : on === 0 ? false : "indeterminate";
          // Unticking this whole group must still leave a task somewhere.
          const groupLocked = on > 0 && kept - on === 0;
          const isIt = group.owner === "it";
          return (
            <section key={group.owner} className="grid gap-1 rounded-lg border bg-muted/20 p-2">
              <div className="flex flex-wrap items-center gap-3 px-2 py-1">
                <Checkbox
                  id={groupId}
                  checked={state}
                  disabled={groupLocked}
                  onCheckedChange={() => toggle(ids, state !== true)}
                />
                <Label htmlFor={groupId} className="font-medium">
                  {OWNER_LABELS[group.owner]}
                </Label>
                <span className="text-xs text-muted-foreground">
                  {on} of {pluralCount(ids.length, "task")}
                </span>
                {helpdesk && isIt && on > 0 && (
                  <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                    <Ticket className="size-3" aria-hidden />
                    {pluralCount(on, "helpdesk ticket")}
                  </span>
                )}
              </div>
              <ul className="grid gap-0.5 pl-7">
                {group.tasks.map((task) => {
                  const id = `${idPrefix}-${task.id}`;
                  const ticked = !left.has(task.id);
                  return (
                    <li
                      key={task.id}
                      className="flex items-start gap-3 rounded-md px-2 py-1.5 hover:bg-muted/50"
                    >
                      <Checkbox
                        id={id}
                        checked={ticked}
                        disabled={ticked && kept === 1}
                        onCheckedChange={(value) => toggle([task.id], value === true)}
                        className="mt-0.5"
                      />
                      <div className="grid min-w-0 flex-1 gap-0.5">
                        <Label
                          htmlFor={id}
                          className={
                            ticked ? "font-normal" : "font-normal text-muted-foreground line-through"
                          }
                        >
                          {task.title}
                        </Label>
                        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                          <span>{dueLabel(task.due_offset_days)}</span>
                          {task.is_mandatory && <Badge variant="outline">Required</Badge>}
                          {helpdesk && isIt && ticked && (
                            <span className="inline-flex items-center gap-1">
                              <Ticket className="size-3" aria-hidden />
                              Helpdesk ticket
                            </span>
                          )}
                        </p>
                        {isIt && ticked && items && onItemsChange && takesItems(task.title) && (
                          <ItItemsEditor
                            label="Items to hand over"
                            idPrefix={`${id}-items`}
                            items={items[task.id] ?? []}
                            suggestions={JOINER_ITEM_SUGGESTIONS}
                            onChange={(next) => onItemsChange({ ...items, [task.id]: next })}
                          />
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
