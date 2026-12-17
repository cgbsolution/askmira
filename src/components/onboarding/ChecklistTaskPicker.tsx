"use client";

import { Ticket } from "lucide-react";

import { OWNER_LABELS, pluralCount } from "@/components/onboarding/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/context/AuthContext";
import type { OnboardingTemplateTask } from "@/lib/types/onboarding";

interface ChecklistTaskPickerProps {
  /** The chosen checklist's tasks, in its order. */
  tasks: OnboardingTemplateTask[];
  /** Ids of the tasks unticked for this joiner. */
  skipped: string[];
  onChange: (skipped: string[]) => void;
  idPrefix?: string;
}

function dueLabel(days: number): string {
  if (days === 0) return "on joining day";
  const n = Math.abs(days);
  return days < 0
    ? `${pluralCount(n, "day")} before joining`
    : `${pluralCount(n, "day")} after joining`;
}

/**
 * The checklist's tasks with a tick each, all ticked to start with. HR unticks what
 * does not apply to this joiner (a laptop for a rehire who has one, a fresher's
 * previous-employment documents); only ticked tasks go on their plan. With CGB
 * Helpdesk linked, each ticked IT task becomes its own helpdesk ticket.
 */
export function ChecklistTaskPicker({
  tasks,
  skipped,
  onChange,
  idPrefix = "checklist-task",
}: ChecklistTaskPickerProps) {
  const { tenant } = useAuth();
  const helpdesk = Boolean(tenant?.linked_products?.helpdesk);
  const ordered = [...tasks].sort((a, b) => a.sort_order - b.sort_order);
  const left = new Set(skipped);
  const kept = ordered.length - ordered.filter((task) => left.has(task.id)).length;
  const tickets = ordered.filter((task) => task.owner_type === "it" && !left.has(task.id)).length;

  const toggle = (id: string, on: boolean) => {
    const next = new Set(left);
    if (on) next.delete(id);
    else next.add(id);
    onChange(ordered.filter((task) => next.has(task.id)).map((task) => task.id));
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
      <ul className="grid gap-1">
        {ordered.map((task) => {
          const id = `${idPrefix}-${task.id}`;
          const on = !left.has(task.id);
          const lastOne = on && kept === 1;
          return (
            <li key={task.id} className="flex items-start gap-3 rounded-lg px-2 py-1.5 hover:bg-muted/50">
              <Checkbox
                id={id}
                checked={on}
                disabled={lastOne}
                onCheckedChange={(value) => toggle(task.id, value === true)}
                className="mt-0.5"
              />
              <div className="grid min-w-0 flex-1 gap-0.5">
                <Label
                  htmlFor={id}
                  className={on ? "font-normal" : "font-normal text-muted-foreground line-through"}
                >
                  {task.title}
                </Label>
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                  <span>{OWNER_LABELS[task.owner_type]}</span>
                  <span aria-hidden>·</span>
                  <span>{dueLabel(task.due_offset_days)}</span>
                  {task.is_mandatory && <Badge variant="outline">Required</Badge>}
                  {helpdesk && task.owner_type === "it" && on && (
                    <span className="inline-flex items-center gap-1">
                      <Ticket className="size-3" aria-hidden />
                      Helpdesk ticket
                    </span>
                  )}
                </p>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
