"use client";

import { FileText, X } from "lucide-react";
import React from "react";

import { DatePicker } from "@/components/common/DatePicker";
import { FormField } from "@/components/common/FormField";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FileInput } from "@/components/ui/file-input";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { INDIAN_STATES } from "@/lib/states";
import type { JoiningField } from "@/lib/types/joining";
import { cn, todayISO } from "@/lib/utils";

/** Answers as the form holds them: text for most fields, true for a ticked box. */
export type JoiningValue = string | boolean;

/** The fields in their order, under the section each one names. */
export function bySection(fields: readonly JoiningField[]): { section: string; fields: JoiningField[] }[] {
  const groups: { section: string; fields: JoiningField[] }[] = [];
  for (const field of fields) {
    const last = groups[groups.length - 1];
    if (last && last.section === field.section) last.fields.push(field);
    else groups.push({ section: field.section, fields: [field] });
  }
  return groups;
}

/** Digits and one decimal point, at most two places: refused as typed, not only on send. */
export function cleanNumber(raw: string): string {
  let out = raw.replace(/[^\d.]/g, "");
  const dot = out.indexOf(".");
  if (dot !== -1) out = out.slice(0, dot + 1) + out.slice(dot + 1).replace(/\./g, "").slice(0, 2);
  return out.replace(/^0+(?=\d)/, "").slice(0, 15);
}

/** What a phone number may hold: digits, + - ( ) and spaces. */
export function cleanPhone(raw: string): string {
  return raw.replace(/[^\d+\-() ]/g, "").slice(0, 32);
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** The same first checks the server makes, so most mistakes show before sending. */
export function checkJoiningAnswer(field: JoiningField, value: JoiningValue | undefined, files: File[]): string | null {
  if (field.type === "file") return field.required && files.length === 0 ? "Attach this document." : null;
  if (field.type === "consent") return field.required && value !== true ? "Tick to confirm." : null;
  const text = typeof value === "string" ? value.trim() : "";
  if (!text) return field.required ? "This is required." : null;
  if (field.type === "email" && !EMAIL.test(text)) return "Enter a valid email address.";
  if (field.type === "phone" && text.replace(/\D/g, "").length < 6) return "Enter a valid phone number.";
  if (field.saves_to === "date_of_birth" && text >= todayISO()) return "A date of birth has to be in the past.";
  if (field.saves_to?.endsWith(".pincode") && !/^[1-9]\d{5}$/.test(text)) return "Enter a six-digit PIN code.";
  if (field.saves_to === "bank.ifsc" && !/^[A-Za-z]{4}0[A-Za-z0-9]{6}$/.test(text)) {
    return "An IFSC is 11 characters: four letters, 0, then six letters or digits.";
  }
  if (field.saves_to === "pan" && !/^[A-Za-z]{5}\d{4}[A-Za-z]$/.test(text)) {
    return "A PAN is ten characters: five letters, four digits, one letter.";
  }
  // Letters in any script (with their vowel signs), spaces and . ' - only.
  if (field.saves_to === "emergency_contact.name" && !(/^[\p{L}\p{M} .'-]+$/u.test(text) && /\p{L}/u.test(text))) {
    return "Use letters only: no numbers or symbols.";
  }
  return null;
}

export function JoiningFieldInput({
  field,
  value,
  files = [],
  error,
  maxFiles = 5,
  maxBytes,
  disabled,
  onValue,
  onFiles,
}: {
  field: JoiningField;
  value: JoiningValue | undefined;
  files?: File[];
  error?: string | null;
  maxFiles?: number;
  maxBytes?: number;
  disabled?: boolean;
  onValue: (value: JoiningValue) => void;
  onFiles?: (files: File[]) => void;
}) {
  const id = `joining-${field.key}`;
  const text = typeof value === "string" ? value : "";
  const invalid = Boolean(error);

  if (field.type === "consent") {
    return (
      <div className="grid gap-1.5 sm:col-span-2">
        <div className="flex items-start gap-3 rounded-lg border p-3">
          <Checkbox
            id={id}
            checked={value === true}
            disabled={disabled}
            aria-invalid={invalid}
            onCheckedChange={(on) => onValue(on === true)}
            className="mt-0.5"
          />
          <Label htmlFor={id} className="leading-relaxed font-normal">
            {field.label}
            {field.required && <span className="text-destructive"> *</span>}
          </Label>
        </div>
        {error && (
          <p id={`${id}-error`} className="text-xs text-destructive">
            {error}
          </p>
        )}
      </div>
    );
  }

  let control: React.ReactNode;
  switch (field.type) {
    case "long_text":
      control = (
        <Textarea
          id={id}
          value={text}
          rows={3}
          maxLength={2000}
          disabled={disabled}
          aria-invalid={invalid}
          onChange={(event) => onValue(event.target.value)}
        />
      );
      break;
    case "date":
      control = (
        <DatePicker
          id={id}
          value={text}
          disabled={disabled}
          invalid={invalid}
          max={field.saves_to === "date_of_birth" ? todayISO() : undefined}
          onChange={(day) => onValue(day)}
        />
      );
      break;
    case "choice":
    case "state":
      control = (
        <Select value={text} disabled={disabled} onValueChange={(choice) => onValue(choice)}>
          <SelectTrigger id={id} className="w-full" aria-invalid={invalid}>
            <SelectValue placeholder="Choose" />
          </SelectTrigger>
          <SelectContent>
            {field.type === "state"
              ? INDIAN_STATES.map((state) => (
                  <SelectItem key={state.code} value={state.code}>
                    {state.name}
                  </SelectItem>
                ))
              : field.options.map((option) => (
                  <SelectItem key={option} value={option}>
                    {option}
                  </SelectItem>
                ))}
          </SelectContent>
        </Select>
      );
      break;
    case "file":
      control = (
        <div className="grid gap-2">
          {files.length < maxFiles && (
            <FileInput
              id={id}
              multiple
              accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
              maxBytes={maxBytes}
              disabled={disabled}
              aria-invalid={invalid}
              buttonLabel={files.length ? "Add another" : "Choose file"}
              placeholder="PDF, PNG or JPEG"
              file={null}
              onChange={(event) => {
                const picked = Array.from(event.target.files ?? []);
                onFiles?.([...files, ...picked].slice(0, maxFiles));
                event.target.value = "";
              }}
            />
          )}
          {files.length > 0 && (
            <ul className="grid gap-1">
              {files.map((file, index) => (
                <li
                  key={`${file.name}-${index}`}
                  className="flex items-center gap-2 rounded-md bg-muted/60 px-2 py-1.5 text-sm"
                >
                  <FileText className="size-4 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1 truncate">{file.name}</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-7"
                    aria-label={`Remove ${file.name}`}
                    disabled={disabled}
                    onClick={() => onFiles?.(files.filter((_, at) => at !== index))}
                  >
                    <X />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      );
      break;
    default:
      control = (
        <Input
          id={id}
          type={field.type === "email" ? "email" : "text"}
          inputMode={field.type === "number" ? "decimal" : field.type === "phone" ? "tel" : undefined}
          autoComplete={field.type === "email" ? "email" : field.type === "phone" ? "tel" : "off"}
          value={text}
          maxLength={field.type === "email" ? 320 : 255}
          disabled={disabled}
          aria-invalid={invalid}
          onChange={(event) => {
            const raw = event.target.value;
            onValue(field.type === "number" ? cleanNumber(raw) : field.type === "phone" ? cleanPhone(raw) : raw);
          }}
        />
      );
  }

  return (
    <FormField
      htmlFor={id}
      label={field.label}
      required={field.required}
      hint={field.help ?? undefined}
      error={error}
      className={cn((field.type === "long_text" || field.type === "file") && "sm:col-span-2")}
    >
      {control}
    </FormField>
  );
}
