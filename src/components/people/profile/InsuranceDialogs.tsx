"use client";

import { Loader2, Paperclip, Trash2, Undo2 } from "lucide-react";
import React, { useEffect, useState } from "react";
import { toast } from "sonner";

import { AmountInput } from "@/components/common/AmountInput";
import { DatePicker } from "@/components/common/DatePicker";
import { FormField } from "@/components/common/FormField";
import { apiMessage, personName } from "@/components/people/labels";
import { RELATIONSHIP } from "@/components/people/profile/labels";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FileInput } from "@/components/ui/file-input";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useUploadLimit } from "@/hooks/useUploadLimit";
import { post, put } from "@/lib/api";
import type {
  EmployeeProfile,
  EmployeeRecord,
  FamilyMember,
  InsuranceCard,
  InsuranceCardKind,
} from "@/lib/types/people";

const KINDS: { value: InsuranceCardKind; label: string }[] = [
  { value: "esic", label: "ESIC card" },
  { value: "health", label: "Health insurance" },
  { value: "accident", label: "Personal accident" },
  { value: "life", label: "Term life" },
  { value: "other", label: "Other insurance" },
];

const ACCEPT = "application/pdf,image/png,image/jpeg,.pdf,.png,.jpg,.jpeg";
/** As the server: letters and digits, with spaces or / - . _ ( ) between. */
const NUMBER = /^[A-Za-z0-9](?:[A-Za-z0-9 ./_()-]*[A-Za-z0-9)])?$/;
const NUMBER_MESSAGE = "Use letters and digits, with only spaces or / - . _ ( ) between them.";
/** The employee, in the "Covers" list. */
const SELF = "__self__";

// ── The ESIC number ────────────────────────────────────────────────────────

/** HR enters, corrects or clears the one ESIC number payroll uses. */
export function EsicNumberDialog({
  open,
  onOpenChange,
  employee,
  current,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employee: EmployeeRecord;
  current: string | null;
  onSaved: (profile: EmployeeProfile) => void;
}) {
  const [number, setNumber] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setNumber((current ?? "").replace(/\D/g, ""));
    setError(null);
  }, [open, current]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (number && number.length !== 10) {
      // Never cut to ten: part of the company's 17-digit code would look like a real number.
      setError(
        number.length === 17
          ? "That is 17 digits, which is a company's ESIC code. Enter the employee's own 10-digit number."
          : `An ESIC number has 10 digits. This has ${number.length}.`,
      );
      return;
    }
    if ((number || null) === (current?.trim() || null)) {
      onOpenChange(false);
      return;
    }
    setError(null);
    setIsSaving(true);
    try {
      const saved = await put<EmployeeProfile>(`/employees/${employee.id}/profile`, {
        change: { section: "statutory", data: { esi_number: number || null } },
      });
      toast.success(number ? "ESIC number saved" : "ESIC number removed");
      onSaved(saved);
      onOpenChange(false);
    } catch (caught) {
      setError(apiMessage(caught, "The ESIC number could not be saved."));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !isSaving && onOpenChange(next)}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="grid gap-5" noValidate>
          <DialogHeader>
            <DialogTitle>ESIC number</DialogTitle>
            <DialogDescription>
              {`Saved straight onto ${personName(employee)}'s record and written to the audit log.`}
            </DialogDescription>
          </DialogHeader>
          <FormField
            htmlFor="esic-number"
            label="ESIC number"
            hint="10 digits, as printed on the ESIC card. Leave it empty if they have none."
            error={error}
          >
            <Input
              id="esic-number"
              inputMode="numeric"
              autoComplete="off"
              value={number}
              disabled={isSaving}
              aria-invalid={Boolean(error)}
              onChange={(event) => {
                setNumber(event.target.value.replace(/\D/g, "").slice(0, 24));
                setError(null);
              }}
            />
          </FormField>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={isSaving} onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSaving}>
              {isSaving && <Loader2 className="animate-spin" />} Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ── An insurance card ──────────────────────────────────────────────────────

interface Draft {
  kind: InsuranceCardKind | "";
  member: string;
  insurer: string;
  cardNumber: string;
  policyNumber: string;
  sumInsured: string;
  validFrom: string;
  validUntil: string;
  remarks: string;
}

function draftOf(card: InsuranceCard | null): Draft {
  return {
    kind: card?.kind ?? "",
    member: card?.member_name ?? SELF,
    insurer: card?.insurer ?? "",
    cardNumber: card?.card_number ?? "",
    policyNumber: card?.policy_number ?? "",
    sumInsured: (card?.sum_insured ?? "").replace(/\.0+$/, ""),
    validFrom: card?.valid_from ?? "",
    validUntil: card?.valid_until ?? "",
    remarks: card?.remarks ?? "",
  };
}

/**
 * HR adds or edits one card, with its file.
 *
 * An ESIC card is only its file and dates: its number is the ESIC number on
 * the record. Any other card needs its insurer, and its number or its file.
 */
export function InsuranceCardDialog({
  open,
  onOpenChange,
  card,
  employee,
  esicNumber,
  family,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The card being edited; null to add one. */
  card: InsuranceCard | null;
  employee: EmployeeRecord;
  esicNumber: string | null;
  family: FamilyMember[];
  onSaved: () => void;
}) {
  // What is being edited is kept while the dialog closes, so it does not flash to "Add".
  const [subject, setSubject] = useState<InsuranceCard | null>(card);
  const [draft, setDraft] = useState<Draft>(() => draftOf(card));
  const [file, setFile] = useState<File | null>(null);
  const [removeFile, setRemoveFile] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const limit = useUploadLimit();

  useEffect(() => {
    if (!open) return;
    setSubject(card);
    setDraft(draftOf(card));
    setFile(null);
    setRemoveFile(false);
    setErrors({});
    setServerError(null);
  }, [open, card]);

  const set = (changes: Partial<Draft>) => setDraft((now) => ({ ...now, ...changes }));
  const isEsic = draft.kind === "esic";
  const keepsFile = Boolean(subject?.has_file) && !removeFile;

  // Each name once; a covered person since taken off the family list stays selectable.
  const members = new Map<string, string>();
  for (const person of family) {
    const name = person.name.trim();
    if (name && !members.has(name)) members.set(name, `${name} (${RELATIONSHIP[person.relationship]})`);
  }
  if (subject?.member_name && !members.has(subject.member_name)) {
    members.set(subject.member_name, subject.member_name);
  }

  const check = (): Record<string, string> => {
    const found: Record<string, string> = {};
    if (!draft.kind) found.kind = "Choose the type of card.";
    if (!isEsic) {
      if (!draft.insurer.trim()) found.insurer = "Enter the insurer.";
      const cardNumber = draft.cardNumber.trim();
      const policyNumber = draft.policyNumber.trim();
      if (cardNumber && !NUMBER.test(cardNumber)) found.cardNumber = NUMBER_MESSAGE;
      if (policyNumber && !NUMBER.test(policyNumber)) found.policyNumber = NUMBER_MESSAGE;
      if (draft.sumInsured && !/[1-9]/.test(draft.sumInsured)) {
        found.sumInsured = "Enter an amount above zero, or leave it empty.";
      }
      if (draft.kind && !cardNumber && !file && !keepsFile) {
        found.cardNumber = "Enter the card number, or attach the card.";
      }
    } else if (!file && !keepsFile) {
      found.file = "Attach the ESIC card.";
    }
    if (draft.validFrom && draft.validUntil && draft.validUntil < draft.validFrom) {
      found.validUntil = "The card cannot expire before it starts.";
    }
    if (file) {
      const problem = limit.check(file);
      if (problem) found.file = problem;
      else if (!/\.(pdf|png|jpe?g)$/i.test(file.name)) found.file = "Choose a PDF, PNG or JPEG file.";
    }
    return found;
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const found = check();
    setErrors(found);
    setServerError(null);
    if (Object.keys(found).length) return;

    const form = new FormData();
    const put_ = (key: string, value: string) => {
      if (value.trim()) form.set(key, value.trim());
    };
    form.set("kind", draft.kind);
    if (draft.member !== SELF) put_("member_name", draft.member);
    if (!isEsic) {
      put_("insurer", draft.insurer);
      put_("card_number", draft.cardNumber);
      put_("policy_number", draft.policyNumber);
      put_("sum_insured", draft.sumInsured.replace(/\.$/, ""));
    }
    put_("valid_from", draft.validFrom);
    put_("valid_until", draft.validUntil);
    put_("remarks", draft.remarks);
    if (file) form.set("file", file);
    else if (subject && removeFile) form.set("remove_file", "true");

    setIsSaving(true);
    try {
      const base = `/employees/${employee.id}/insurance-cards`;
      if (subject) await put(`${base}/${subject.id}`, form, { timeout: 120_000 });
      else await post(base, form, { timeout: 120_000 });
      toast.success(subject ? "Card saved" : "Card added");
      onSaved();
      onOpenChange(false);
    } catch (caught) {
      setServerError(apiMessage(caught, "The card could not be saved."));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !isSaving && onOpenChange(next)}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <form onSubmit={submit} className="grid gap-5" noValidate>
          <DialogHeader>
            <DialogTitle>{subject ? "Edit insurance card" : "Add an insurance card"}</DialogTitle>
            <DialogDescription>
              {`Saved straight onto ${personName(employee)}'s record. They can see it and cannot change it.`}
            </DialogDescription>
          </DialogHeader>

          {serverError && (
            <Alert variant="destructive">
              <AlertDescription>{serverError}</AlertDescription>
            </Alert>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField htmlFor="card-kind" label="Type" error={errors.kind}>
              <Select
                value={draft.kind}
                onValueChange={(value) => {
                  set({ kind: value as InsuranceCardKind });
                  setErrors({});
                }}
                disabled={isSaving}
              >
                <SelectTrigger id="card-kind" className="w-full" aria-invalid={Boolean(errors.kind)}>
                  <SelectValue placeholder="Choose the type" />
                </SelectTrigger>
                <SelectContent>
                  {KINDS.map((kind) => (
                    <SelectItem key={kind.value} value={kind.value}>
                      {kind.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
            <FormField
              htmlFor="card-member"
              label="Covers"
              hint={members.size === 0 ? "Family members added on the Family & nominees tab can be chosen here." : undefined}
            >
              <Select value={draft.member} onValueChange={(member) => set({ member })} disabled={isSaving}>
                <SelectTrigger id="card-member" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={SELF}>{`${personName(employee)} (employee)`}</SelectItem>
                  {Array.from(members, ([name, label]) => (
                    <SelectItem key={name} value={name}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>

            {isEsic ? (
              <p className="text-sm text-muted-foreground sm:col-span-2">
                {esicNumber ? (
                  <>
                    This card shows the ESIC number on the record,{" "}
                    <span className="font-mono text-foreground">{esicNumber}</span>.
                  </>
                ) : (
                  "This card shows the ESIC number on the record. None is recorded yet: add it with Edit, above the cards."
                )}
              </p>
            ) : (
              <>
                <FormField htmlFor="card-insurer" label="Insurer" error={errors.insurer}>
                  <Input
                    id="card-insurer"
                    value={draft.insurer}
                    maxLength={160}
                    disabled={isSaving}
                    placeholder="e.g. Star Health"
                    aria-invalid={Boolean(errors.insurer)}
                    onChange={(event) => set({ insurer: event.target.value })}
                  />
                </FormField>
                <FormField
                  htmlFor="card-number"
                  label="Card number"
                  hint="The member or card number printed on it. Needed if no card is attached."
                  error={errors.cardNumber}
                >
                  <Input
                    id="card-number"
                    value={draft.cardNumber}
                    maxLength={64}
                    autoComplete="off"
                    disabled={isSaving}
                    aria-invalid={Boolean(errors.cardNumber)}
                    onChange={(event) => set({ cardNumber: event.target.value })}
                  />
                </FormField>
                <FormField htmlFor="card-policy" label="Policy number" optional error={errors.policyNumber}>
                  <Input
                    id="card-policy"
                    value={draft.policyNumber}
                    maxLength={64}
                    autoComplete="off"
                    disabled={isSaving}
                    aria-invalid={Boolean(errors.policyNumber)}
                    onChange={(event) => set({ policyNumber: event.target.value })}
                  />
                </FormField>
                <FormField htmlFor="card-sum" label="Sum insured (₹)" optional error={errors.sumInsured}>
                  <AmountInput
                    id="card-sum"
                    value={draft.sumInsured}
                    disabled={isSaving}
                    aria-invalid={Boolean(errors.sumInsured)}
                    onValueChange={(sumInsured) => set({ sumInsured })}
                  />
                </FormField>
              </>
            )}

            <FormField htmlFor="card-from" label="Valid from" optional>
              <DatePicker
                id="card-from"
                value={draft.validFrom}
                disabled={isSaving}
                onChange={(validFrom) => set({ validFrom })}
              />
            </FormField>
            <FormField htmlFor="card-until" label="Valid until" optional error={errors.validUntil}>
              <DatePicker
                id="card-until"
                value={draft.validUntil}
                min={draft.validFrom || null}
                disabled={isSaving}
                invalid={Boolean(errors.validUntil)}
                onChange={(validUntil) => set({ validUntil })}
              />
            </FormField>
          </div>

          {subject?.has_file && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-3 py-2">
              <span className="flex items-center gap-2 text-sm">
                <Paperclip className="size-4 text-muted-foreground" aria-hidden />
                {file
                  ? "The attached card is replaced when you save."
                  : removeFile
                    ? "The attached card is removed when you save."
                    : "A card is attached."}
              </span>
              {!file && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={isSaving}
                  onClick={() => setRemoveFile((now) => !now)}
                >
                  {removeFile ? <Undo2 /> : <Trash2 />}
                  {removeFile ? "Keep it" : "Remove it"}
                </Button>
              )}
            </div>
          )}
          <FormField
            htmlFor="card-file"
            label={keepsFile ? "Replace the card" : "Card"}
            optional={!isEsic || keepsFile}
            hint={`PDF, PNG or JPEG, up to ${limit.label}.`}
            error={errors.file}
          >
            <FileInput
              id="card-file"
              accept={ACCEPT}
              file={file}
              disabled={isSaving}
              aria-invalid={Boolean(errors.file)}
              onChange={(event) => {
                setFile(event.target.files?.[0] ?? null);
                setErrors((now) => ({ ...now, file: "" }));
              }}
            />
          </FormField>

          <FormField htmlFor="card-remarks" label="Remarks" optional>
            <Textarea
              id="card-remarks"
              rows={2}
              value={draft.remarks}
              maxLength={500}
              disabled={isSaving}
              placeholder="e.g. Cashless at network hospitals. Helpline 1800 000 0000."
              onChange={(event) => set({ remarks: event.target.value })}
            />
          </FormField>

          <DialogFooter>
            <Button type="button" variant="outline" disabled={isSaving} onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSaving}>
              {isSaving && <Loader2 className="animate-spin" />} {subject ? "Save" : "Add card"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
