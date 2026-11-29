"use client";

import { X } from "lucide-react";
import React, { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Several email addresses: type one and press Enter, comma or space, or paste a
 * list. Each becomes a chip that can be removed.
 */
export function EmailListInput({
  id,
  value,
  onChange,
  max = 10,
  placeholder = "name@company.com, press Enter to add",
  disabled,
}: {
  id: string;
  value: string[];
  onChange: (emails: string[]) => void;
  max?: number;
  placeholder?: string;
  disabled?: boolean;
}) {
  const [draft, setDraft] = useState("");
  const [problem, setProblem] = useState<string | null>(null);

  const add = (raw: string) => {
    const typed = raw.split(/[\s,;]+/).map((part) => part.trim().toLowerCase()).filter(Boolean);
    if (typed.length === 0) return true;
    const bad = typed.filter((email) => !EMAIL.test(email));
    const next = [...value];
    for (const email of typed) {
      if (EMAIL.test(email) && !next.includes(email) && next.length < max) next.push(email);
    }
    onChange(next);
    if (bad.length) {
      setProblem(`Not an email address: ${bad.join(", ")}`);
      setDraft(bad.join(", "));
      return false;
    }
    if (typed.length + value.length > max) setProblem(`At most ${max} addresses.`);
    else setProblem(null);
    setDraft("");
    return true;
  };

  return (
    <div className="grid gap-1.5">
      {value.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {value.map((email) => (
            <Badge key={email} variant="secondary" className="gap-1 pr-1">
              {email}
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-5 rounded-sm"
                aria-label={`Remove ${email}`}
                disabled={disabled}
                onClick={() => onChange(value.filter((other) => other !== email))}
              >
                <X className="size-3" />
              </Button>
            </Badge>
          ))}
        </div>
      )}
      <Input
        id={id}
        value={draft}
        disabled={disabled || value.length >= max}
        placeholder={value.length >= max ? `At most ${max} addresses` : placeholder}
        aria-invalid={Boolean(problem)}
        onChange={(event) => {
          setDraft(event.target.value);
          setProblem(null);
        }}
        onKeyDown={(event) => {
          if (["Enter", ",", ";"].includes(event.key)) {
            event.preventDefault();
            add(draft);
          } else if (event.key === "Backspace" && !draft && value.length) {
            onChange(value.slice(0, -1));
          }
        }}
        onBlur={() => add(draft)}
        onPaste={(event) => {
          const text = event.clipboardData.getData("text");
          if (/[\s,;]/.test(text)) {
            event.preventDefault();
            add(`${draft} ${text}`);
          }
        }}
      />
      {problem && <p className="text-xs text-destructive">{problem}</p>}
    </div>
  );
}
