"use client";

import { Loader2, Plus } from "lucide-react";
import React, { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { FormField } from "@/components/common/FormField";
import { MonthPicker } from "@/components/common/MonthPicker";
import { apiMessage } from "@/components/payroll/labels";
import { REIMBURSEMENT_SOURCES_TEXT } from "@/components/payroll/reimbursement-runs/shared";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { get, post } from "@/lib/api";
import type { EntityOption } from "@/lib/types/payroll";
import type { ReimbursementRun, ReimbursementRunInput } from "@/lib/types/reimbursement-runs";

function thisMonth(): string {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
}

/** Open a draft reimbursement run for a company and month. */
export function CreateReimbursementRunDialog({
  onCreated,
}: {
  onCreated: (run: ReimbursementRun) => void;
}) {
  const [open, setOpen] = useState(false);
  const [entities, setEntities] = useState<EntityOption[]>([]);
  const [entityId, setEntityId] = useState("");
  const [month, setMonth] = useState(thisMonth());
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  // A second click in the same moment, before React re-renders the button
  // disabled, must not send a second request.
  const submitting = useRef(false);

  useEffect(() => {
    if (!open) return;
    get<EntityOption[]>("/org/legal-entities")
      .then((rows) => {
        const active = rows.filter((row) => row.is_active);
        setEntities(active);
        if (active.length === 1) setEntityId(active[0].id);
      })
      .catch((caught) => setError(apiMessage(caught, "Could not load the companies.")));
  }, [open]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submitting.current) return;
    if (!entityId) return setError("Choose the company whose claims this run pays.");
    if (!/^\d{4}-\d{2}$/.test(month)) return setError("Choose the month.");
    setError(null);
    submitting.current = true;
    setIsSaving(true);
    try {
      const body: ReimbursementRunInput = {
        legal_entity_id: entityId,
        period_year: Number(month.slice(0, 4)),
        period_month: Number(month.slice(5, 7)),
      };
      const run = await post<ReimbursementRun>("/payroll/reimbursement-runs", body);
      toast.success("Reimbursement run opened. Collect it to see what is due.");
      setOpen(false);
      onCreated(run);
    } catch (caught) {
      setError(apiMessage(caught, "Could not open the reimbursement run."));
    } finally {
      submitting.current = false;
      setIsSaving(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (isSaving) return;
        setOpen(next);
        if (!next) setError(null);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline">
          <Plus /> New reimbursement run
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <form onSubmit={(event) => void submit(event)} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Open a reimbursement run</DialogTitle>
            <DialogDescription>
              Pays the month&apos;s {REIMBURSEMENT_SOURCES_TEXT}, apart from salary. Nothing on it
              reaches the payroll run, the payslip or the salary register.
            </DialogDescription>
          </DialogHeader>
          <FormField htmlFor="reimbursement-entity" label="Company" required>
            <Select value={entityId} onValueChange={setEntityId}>
              <SelectTrigger id="reimbursement-entity" className="w-full">
                <SelectValue
                  placeholder={entities.length ? "Choose a company" : "No companies"}
                />
              </SelectTrigger>
              <SelectContent>
                {entities.map((entity) => (
                  <SelectItem key={entity.id} value={entity.id}>
                    {entity.name} ({entity.code})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>
          <FormField
            htmlFor="reimbursement-month"
            label="Month"
            required
            hint="This month or an earlier one. Claims approved and unpaid by then are collected."
          >
            <MonthPicker
              id="reimbursement-month"
              value={month}
              onChange={setMonth}
              max={thisMonth()}
            />
          </FormField>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isSaving}
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSaving}>
              {isSaving && <Loader2 className="animate-spin" />}
              Open run
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
