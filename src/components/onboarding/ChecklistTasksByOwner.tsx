"use client";

import { Ticket } from "lucide-react";

import { dueLabel, groupByOwner } from "@/components/onboarding/ChecklistTaskPicker";
import { OWNER_LABELS, TASK_TYPE_LABELS, pluralCount } from "@/components/onboarding/shared";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/context/AuthContext";
import type { OnboardingTemplateTask } from "@/lib/types/onboarding";

/**
 * A checklist's tasks, read only, grouped by who does them (New joiner, HR, IT…).
 * Shown on Checklists; the same groups with a tick each are in Add employees,
 * where HR chooses the tasks for one joiner.
 */
export function ChecklistTasksByOwner({ tasks }: { tasks: OnboardingTemplateTask[] }) {
  const { tenant } = useAuth();
  const helpdesk = Boolean(tenant?.linked_products?.helpdesk);
  const groups = groupByOwner(tasks);

  if (groups.length === 0) {
    return <p className="text-sm text-muted-foreground">No tasks yet.</p>;
  }
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {groups.map((group) => {
        const isIt = group.owner === "it";
        return (
          <section
            key={group.owner}
            className="grid content-start gap-1 rounded-lg border bg-card p-3"
          >
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-medium">{OWNER_LABELS[group.owner]}</p>
              <span className="text-xs text-muted-foreground">
                {pluralCount(group.tasks.length, "task")}
              </span>
              {helpdesk && isIt && (
                <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                  <Ticket className="size-3" aria-hidden />
                  {pluralCount(group.tasks.length, "helpdesk ticket")} per joiner
                </span>
              )}
            </div>
            <ul className="grid gap-1.5">
              {group.tasks.map((task) => (
                <li key={task.id} className="grid gap-0.5">
                  <span className="text-sm">{task.title}</span>
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                    <span>{TASK_TYPE_LABELS[task.task_type]}</span>
                    <span aria-hidden>·</span>
                    <span>{dueLabel(task.due_offset_days)}</span>
                    {task.is_mandatory && <Badge variant="outline">Required</Badge>}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
