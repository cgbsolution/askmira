"use client";

import { Ticket } from "lucide-react";

import { ItItemsEditor, takesItems } from "@/components/common/ItItemsEditor";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/context/AuthContext";
import type { ClearanceTemplate } from "@/lib/types/payroll-ops";

/** An IT department item: with CGB Helpdesk linked, each becomes its own ticket. */
const IT_DEPARTMENT = /^\s*(it|information technology)\b/i;

export function isItDepartment(department: string): boolean {
  return IT_DEPARTMENT.test(department);
}

/** What is usually collected from a leaver, besides the assets on their record. */
export const EXIT_ITEM_SUGGESTIONS = ["Laptop", "Charger", "ID card", "Access card", "Headset"];

/** The item lists to send: ticked IT items with something listed. */
export function exitItemsToSend(
  templates: ClearanceTemplate[],
  skipped: string[],
  items: Record<string, string[]>,
): Record<string, string[]> | undefined {
  const out: Record<string, string[]> = {};
  for (const template of templates) {
    const listed = items[template.id];
    if (isItDepartment(template.department) && !skipped.includes(template.id) && listed?.length) {
      out[template.id] = listed;
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

/**
 * The exit checklist grouped by department, a tick each, all ticked to start
 * with. HR unticks what does not apply to this leaver. An IT item about
 * equipment lists what to collect (the leaver's assets to start with), and
 * with CGB Helpdesk linked every ticked IT item becomes its own ticket.
 */
export function ExitChecklistPicker({
  templates,
  skipped,
  onChange,
  items,
  onItemsChange,
  disabled = false,
}: {
  templates: ClearanceTemplate[];
  skipped: string[];
  onChange: (skipped: string[]) => void;
  items: Record<string, string[]>;
  onItemsChange: (items: Record<string, string[]>) => void;
  disabled?: boolean;
}) {
  const { tenant } = useAuth();
  const helpdesk = Boolean(tenant?.linked_products?.helpdesk);
  const left = new Set(skipped);
  const kept = templates.filter((t) => !left.has(t.id)).length;
  const tickets = templates.filter((t) => isItDepartment(t.department) && !left.has(t.id)).length;

  const groups: { department: string; list: ClearanceTemplate[] }[] = [];
  for (const template of templates) {
    const group = groups.find((g) => g.department === template.department);
    if (group) group.list.push(template);
    else groups.push({ department: template.department, list: [template] });
  }

  const toggle = (ids: string[], on: boolean) => {
    const next = new Set(left);
    for (const id of ids) {
      if (on) next.delete(id);
      else next.add(id);
    }
    onChange(templates.filter((t) => next.has(t.id)).map((t) => t.id));
  };

  return (
    <div className="grid gap-3 rounded-xl border p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="grid gap-1">
          <p className="text-sm font-medium">Exit checklist</p>
          <p className="text-xs text-muted-foreground">
            Untick what does not apply. {plural(kept, "item")} of {templates.length} will be on
            the checklist
            {helpdesk && tickets > 0
              ? `; ${plural(tickets, "IT item")} each become a CGB Helpdesk ticket.`
              : "."}
          </p>
        </div>
        {skipped.length > 0 && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={disabled}
            onClick={() => onChange([])}
          >
            Tick all
          </Button>
        )}
      </div>

      {groups.map(({ department, list }) => {
        const groupId = `exit-dept-${department.replace(/\W+/g, "-")}`;
        const ids = list.map((t) => t.id);
        const on = ids.filter((id) => !left.has(id)).length;
        const state = on === ids.length ? true : on === 0 ? false : "indeterminate";
        const isIt = isItDepartment(department);
        return (
          <section key={department} className="grid gap-1 rounded-lg border bg-muted/20 p-2">
            <div className="flex flex-wrap items-center gap-3 px-2 py-1">
              <Checkbox
                id={groupId}
                checked={state}
                disabled={disabled}
                onCheckedChange={() => toggle(ids, state !== true)}
              />
              <Label htmlFor={groupId} className="font-medium">
                {department}
              </Label>
              <span className="text-xs text-muted-foreground">
                {on} of {plural(ids.length, "item")}
              </span>
              {helpdesk && isIt && on > 0 && (
                <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                  <Ticket className="size-3" aria-hidden />
                  {plural(on, "helpdesk ticket")}
                </span>
              )}
            </div>
            <ul className="grid gap-0.5 pl-7">
              {list.map((template) => {
                const id = `exit-item-${template.id}`;
                const ticked = !left.has(template.id);
                return (
                  <li key={template.id} className="flex items-start gap-3 rounded-md px-2 py-1.5">
                    <Checkbox
                      id={id}
                      checked={ticked}
                      disabled={disabled}
                      onCheckedChange={(value) => toggle([template.id], value === true)}
                      className="mt-0.5"
                    />
                    <div className="grid min-w-0 flex-1 gap-1.5">
                      <Label
                        htmlFor={id}
                        className={
                          ticked ? "font-normal" : "font-normal text-muted-foreground line-through"
                        }
                      >
                        {template.description}
                      </Label>
                      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                        {template.is_mandatory && <Badge variant="outline">Mandatory</Badge>}
                        {helpdesk && isIt && ticked && (
                          <span className="inline-flex items-center gap-1">
                            <Ticket className="size-3" aria-hidden />
                            Helpdesk ticket
                          </span>
                        )}
                      </p>
                      {isIt && ticked && takesItems(template.description) && (
                        <ItItemsEditor
                          label="Items to collect"
                          idPrefix={`${id}-items`}
                          items={items[template.id] ?? []}
                          suggestions={EXIT_ITEM_SUGGESTIONS}
                          disabled={disabled}
                          onChange={(next) => onItemsChange({ ...items, [template.id]: next })}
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
  );
}
