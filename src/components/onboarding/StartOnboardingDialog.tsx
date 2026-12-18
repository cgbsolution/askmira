"use client";

import { Loader2, Rocket } from "lucide-react";
import Link from "next/link";
import React, { useEffect, useState } from "react";
import { toast } from "sonner";

import { DatePicker } from "@/components/common/DatePicker";
import { FormField } from "@/components/common/FormField";
import {
  ChecklistTaskPicker,
  defaultJoinerItems,
  itemsToSend,
} from "@/components/onboarding/ChecklistTaskPicker";
import { pluralCount, useOnboardingRoles } from "@/components/onboarding/shared";
import { apiErrorMessage, InlineProblem } from "@/components/payroll-ops/shared";
import { EmployeePicker, type PickedEmployee } from "@/components/people/EmployeePicker";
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
import { useApiQuery } from "@/hooks/useApiQuery";
import { post } from "@/lib/api";
import type {
  OnboardingPlanDetail,
  OnboardingTemplate,
  PlanCreateInput,
} from "@/lib/types/onboarding";

/**
 * Start onboarding for somebody already on record — a converted offer whose
 * checklist did not start, or a person brought in by import. A new joiner is
 * added under Onboarding → Add employees instead, which does this as its last step.
 */
export function StartOnboardingDialog({
  onStarted,
}: {
  onStarted: (plan: OnboardingPlanDetail) => void;
}) {
  const { ownEmployeeId } = useOnboardingRoles();
  const [open, setOpen] = useState(false);
  const templates = useApiQuery<OnboardingTemplate[]>(open ? "/onboarding/templates" : null);
  const active = (templates.data ?? []).filter((template) => template.active);

  const [employee, setEmployee] = useState<PickedEmployee | null>(null);
  const [templateId, setTemplateId] = useState("");
  const [buddy, setBuddy] = useState<PickedEmployee | null>(null);
  const [skipTaskIds, setSkipTaskIds] = useState<string[]>([]);
  // What IT hands over, per IT equipment task; starts as Laptop and Charger.
  const [itItems, setItItems] = useState<Record<string, string[]>>({});
  const [joiningDate, setJoiningDate] = useState("");
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // The default checklist is the sensible first choice.
  useEffect(() => {
    if (templateId || active.length === 0) return;
    setTemplateId((active.find((template) => template.is_default) ?? active[0]).id);
  }, [active, templateId]);

  const chosen = active.find((template) => template.id === templateId) ?? null;
  const buddyIsJoiner = Boolean(employee && buddy && employee.id === buddy.id);
  const isValid = Boolean(employee) && Boolean(chosen) && !buddyIsJoiner;

  const reset = () => {
    setEmployee(null);
    setTemplateId("");
    setBuddy(null);
    setSkipTaskIds([]);
    setItItems({});
    setJoiningDate("");
    setTouched(false);
    setError(null);
  };

  const submit = async () => {
    setTouched(true);
    if (!isValid || !employee || !chosen) return;
    const input: PlanCreateInput = {
      employee_id: employee.id,
      template_id: chosen.id,
      buddy_employee_id: buddy?.id ?? null,
      joining_date: joiningDate || null,
      skip_task_ids: skipTaskIds.filter((id) => chosen.tasks.some((task) => task.id === id)),
      it_items: itemsToSend(chosen.tasks, skipTaskIds, {
        ...defaultJoinerItems(chosen.tasks),
        ...itItems,
      }),
    };
    setIsSubmitting(true);
    setError(null);
    try {
      const plan = await post<OnboardingPlanDetail>("/onboarding/plans", input);
      toast.success(`Onboarding started for ${plan.employee_name}`);
      setOpen(false);
      reset();
      onStarted(plan);
    } catch (caught) {
      setError(apiErrorMessage(caught, "Onboarding could not be started."));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (isSubmitting) return;
        setOpen(next);
        if (!next) reset();
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline">
          <Rocket /> Start checklist
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Start a checklist for someone already added</DialogTitle>
          <DialogDescription>
            For someone already added without one, such as people brought in from Excel.
          </DialogDescription>
        </DialogHeader>

        {templates.data !== null && active.length === 0 ? (
          <InlineProblem>
            There is no active onboarding checklist yet.{" "}
            <Link href="/onboarding/templates" className="font-medium underline">
              Create one under Checklists
            </Link>{" "}
            first.
          </InlineProblem>
        ) : (
          <div className="grid gap-4">
            <FormField
              htmlFor="onboarding-employee"
              label="Employee"
              error={touched && !employee ? "Choose who to onboard." : null}
            >
              <EmployeePicker
                id="onboarding-employee"
                value={employee}
                onChange={setEmployee}
                excludeId={ownEmployeeId}
                placeholder="Search by name or code"
                disabled={isSubmitting}
              />
            </FormField>

            <FormField
              htmlFor="onboarding-template"
              label="Checklist"
              hint={
                chosen
                  ? `${pluralCount(chosen.task_count - skipTaskIds.length, "task")}${chosen.department_name ? ` · for ${chosen.department_name}` : ""}${chosen.location_name ? ` · at ${chosen.location_name}` : ""}`
                  : undefined
              }
              error={touched && !chosen ? "Choose a checklist." : null}
            >
              <Select
                value={templateId}
                disabled={isSubmitting || templates.isLoading}
                onValueChange={(value) => {
                  setTemplateId(value);
                  setSkipTaskIds([]);
                  setItItems({});
                }}
              >
                <SelectTrigger id="onboarding-template" className="w-full">
                  <SelectValue
                    placeholder={templates.isLoading ? "Loading checklists…" : "Choose a checklist"}
                  />
                </SelectTrigger>
                <SelectContent>
                  {active.map((template) => (
                    <SelectItem key={template.id} value={template.id}>
                      {template.name}
                      {template.is_default ? " (default)" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>

            {chosen && chosen.tasks.length > 0 && (
              <ChecklistTaskPicker
                tasks={chosen.tasks}
                skipped={skipTaskIds}
                onChange={setSkipTaskIds}
                items={{ ...defaultJoinerItems(chosen.tasks), ...itItems }}
                onItemsChange={setItItems}
                idPrefix="onboarding-task"
              />
            )}

            <FormField
              htmlFor="onboarding-buddy"
              label="Buddy"
              optional
              hint="A colleague who shows them around."
              error={buddyIsJoiner ? "Nobody is their own buddy." : null}
            >
              <EmployeePicker
                id="onboarding-buddy"
                value={buddy}
                onChange={setBuddy}
                excludeId={employee?.id ?? null}
                placeholder="Choose a buddy"
                allowClear
                disabled={isSubmitting}
              />
            </FormField>

            <FormField
              htmlFor="onboarding-joining"
              label="Joining date"
              optional
              hint="Leave blank to use the date of joining on their record."
            >
              <DatePicker
                id="onboarding-joining"
                value={joiningDate}
                onChange={setJoiningDate}
                disabled={isSubmitting}
                placeholder="From their record"
              />
            </FormField>

            {error && <InlineProblem>{error}</InlineProblem>}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" disabled={isSubmitting} onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button disabled={isSubmitting || active.length === 0} onClick={() => void submit()}>
            {isSubmitting && <Loader2 className="animate-spin" />}
            Start onboarding
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
