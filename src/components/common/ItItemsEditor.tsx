"use client";

import { Plus, X } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** An IT task about equipment (a laptop, the company's assets) lists the things handed over. */
const EQUIPMENT = /laptop|desktop|computer|hardware|device|equipment|asset|charger|monitor/i;

export function takesItems(title: string): boolean {
  return EQUIPMENT.test(title);
}

/** How the item list sits in a task's instructions; the API reads the same line. */
const ITEMS_LABEL = "Items:";

/** A task's instructions split into the text and its item list ("Items: Laptop, Mouse"). */
export function splitItems(description: string | null | undefined): { text: string; items: string[] } {
  const parts = (description ?? "").split("\n\n");
  const at = parts.findIndex((part) => part.trim().startsWith(ITEMS_LABEL));
  if (at === -1) return { text: description ?? "", items: [] };
  const items = parts[at]
    .trim()
    .slice(ITEMS_LABEL.length)
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  parts.splice(at, 1);
  return { text: parts.join("\n\n").trim(), items };
}

/** The instructions with the item list after them, as `splitItems` reads them back. */
export function joinItems(text: string, items: string[]): string {
  const head = text.trim();
  if (items.length === 0) return head;
  const line = `${ITEMS_LABEL} ${items.join(", ")}`;
  return head ? `${head}\n\n${line}` : line;
}

const MAX_ITEMS = 30;
const MAX_LENGTH = 80;

/**
 * The things IT is to hand over (onboarding) or collect (exit), as removable
 * chips, with a box to add one and a few one-click suggestions. They are listed
 * on the task and in its CGB Helpdesk ticket.
 */
export function ItItemsEditor({
  items,
  onChange,
  suggestions = [],
  label,
  idPrefix,
  disabled = false,
}: {
  items: string[];
  onChange: (items: string[]) => void;
  suggestions?: string[];
  label: string;
  idPrefix: string;
  disabled?: boolean;
}) {
  const [draft, setDraft] = useState("");
  const has = (name: string) => items.some((i) => i.toLowerCase() === name.toLowerCase());

  const add = (raw: string) => {
    const name = raw.replace(/\s+/g, " ").trim().slice(0, MAX_LENGTH);
    if (!name || has(name) || items.length >= MAX_ITEMS) return;
    onChange([...items, name]);
  };

  const offered = suggestions.filter((s) => !has(s));
  const inputId = `${idPrefix}-add`;

  return (
    <div className="grid gap-2 rounded-md border border-dashed bg-background p-2.5">
      <Label htmlFor={inputId} className="text-xs font-medium">
        {label}
      </Label>
      {items.length > 0 ? (
        <ul className="flex flex-wrap gap-1.5" aria-label={label}>
          {items.map((item) => (
            <li
              key={item}
              className="inline-flex items-center gap-1 rounded-full border bg-muted/40 py-0.5 pl-2.5 pr-1 text-xs"
            >
              {item}
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={disabled}
                onClick={() => onChange(items.filter((i) => i !== item))}
                className="size-5 rounded-full text-muted-foreground"
                aria-label={`Remove ${item}`}
              >
                <X className="size-3" />
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-muted-foreground">Nothing listed yet.</p>
      )}
      <div className="flex gap-2">
        <Input
          id={inputId}
          value={draft}
          disabled={disabled || items.length >= MAX_ITEMS}
          maxLength={MAX_LENGTH}
          placeholder="Add an item, e.g. Mouse"
          className="h-8 text-sm"
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              add(draft);
              setDraft("");
            }
          }}
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8"
          disabled={disabled || !draft.trim()}
          onClick={() => {
            add(draft);
            setDraft("");
          }}
        >
          <Plus /> Add
        </Button>
      </div>
      {offered.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {offered.map((name) => (
            <Button
              key={name}
              type="button"
              variant="outline"
              size="sm"
              disabled={disabled}
              onClick={() => add(name)}
              className="h-6 rounded-full border-dashed px-2 text-xs font-normal text-muted-foreground"
            >
              + {name}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}
