"use client";

import { Loader2 } from "lucide-react";
import React, { useEffect, useState } from "react";

import { FormField } from "@/components/common/FormField";
import {
  type BillingValues,
  ConsultantBillingFields,
  billingErrors,
  billingFromRecord,
  billingPayload,
  isConsultant,
} from "@/components/people/ConsultantBillingFields";
import { CustomFieldInputs, useCustomFields } from "@/components/people/CustomFields";
import { EmployeePicker, type PickedEmployee } from "@/components/people/EmployeePicker";
import {
  EMPLOYMENT_STATUS,
  EMPLOYMENT_TYPE,
  GENDER,
  NONE,
  apiMessage,
  fromSelect,
  personName,
} from "@/components/people/labels";
import { useOrgReference } from "@/components/people/useOrgReference";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { useApiQuery } from "@/hooks/useApiQuery";
import { get, patch, post } from "@/lib/api";
import type { EmploymentStatus } from "@/lib/types";
import type { EmployeeInput, EmployeeRecord, EmploymentType, Gender } from "@/lib/types/people";
import { DatePicker } from "@/components/common/DatePicker";
import { formatDay, todayISO } from "@/lib/utils";

/** What the Status list offers: the statuses, plus Abscond — exited, stored as "absconding". */
type StatusChoice = EmploymentStatus | "absconding";

const STATUS_CHOICES: { value: StatusChoice; label: string; leaving?: boolean }[] = [
  { value: "active", label: EMPLOYMENT_STATUS.active.label },
  { value: "on_notice", label: EMPLOYMENT_STATUS.on_notice.label },
  { value: "on_leave", label: EMPLOYMENT_STATUS.on_leave.label },
  { value: "pre_joining", label: EMPLOYMENT_STATUS.pre_joining.label },
  { value: "exited", label: EMPLOYMENT_STATUS.exited.label, leaving: true },
  { value: "absconding", label: "Abscond", leaving: true },
];

const isLeaving = (choice: StatusChoice) => choice === "exited" || choice === "absconding";

type Values = {
  employee_code: string;
  first_name: string;
  last_name: string;
  display_name: string;
  work_email: string;
  personal_email: string;
  phone: string;
  date_of_birth: string;
  gender: string;
  legal_entity_id: string;
  project_id: string;
  location_id: string;
  department_id: string;
  designation: string;
  grade: string;
  employment_type: EmploymentType;
  status: StatusChoice;
  date_of_joining: string;
  probation_end_date: string;
  date_of_exit: string;
  notice_period_days: string;
  billing: BillingValues;
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function toValues(record?: EmployeeRecord): Values {
  return {
    employee_code: record?.employee_code ?? "",
    first_name: record?.first_name ?? "",
    last_name: record?.last_name ?? "",
    display_name: record?.display_name ?? "",
    work_email: record?.work_email ?? "",
    personal_email: record?.personal_email ?? "",
    phone: record?.phone ?? "",
    date_of_birth: record?.date_of_birth ?? "",
    gender: record?.gender ?? NONE,
    legal_entity_id: record?.legal_entity_id ?? NONE,
    project_id: record?.project_id ?? NONE,
    location_id: record?.location_id ?? NONE,
    department_id: record?.department_id ?? NONE,
    designation: record?.designation ?? "",
    grade: record?.grade ?? "",
    employment_type: record?.employment_type ?? "full_time",
    status:
      record?.status === "exited" && record.exit_type === "absconding"
        ? "absconding"
        : (record?.status ?? "active"),
    date_of_joining: record?.date_of_joining ?? "",
    probation_end_date: record?.probation_end_date ?? "",
    date_of_exit: record?.date_of_exit ?? "",
    notice_period_days:
      record?.notice_period_days !== null && record?.notice_period_days !== undefined
        ? String(record.notice_period_days)
        : "",
    billing: billingFromRecord(record),
  };
}

function toPayload(
  values: Values,
  managerId: string | null,
  dottedId: string | null,
  record?: EmployeeRecord,
): EmployeeInput {
  const text = (value: string) => (value.trim() === "" ? null : value.trim());
  // Exited keeps how an exit under Exits recorded it (resignation…); Abscond says so.
  const keptExitType = record?.exit_type && record.exit_type !== "absconding" ? record.exit_type : null;
  const exitType =
    values.status === "absconding" ? "absconding" : values.status === "exited" ? keptExitType : null;
  return {
    employee_code: values.employee_code.trim(),
    first_name: values.first_name.trim(),
    last_name: text(values.last_name),
    display_name: text(values.display_name),
    work_email: values.work_email.trim(),
    personal_email: text(values.personal_email),
    phone: text(values.phone),
    date_of_birth: text(values.date_of_birth),
    gender: fromSelect(values.gender) as Gender | null,
    legal_entity_id: fromSelect(values.legal_entity_id),
    project_id: fromSelect(values.project_id),
    location_id: fromSelect(values.location_id),
    department_id: fromSelect(values.department_id),
    manager_id: managerId,
    dotted_line_manager_id: dottedId,
    designation: text(values.designation),
    grade: text(values.grade),
    employment_type: values.employment_type,
    status: values.status === "absconding" ? "exited" : values.status,
    exit_type: exitType,
    date_of_joining: text(values.date_of_joining),
    probation_end_date: text(values.probation_end_date),
    date_of_exit: text(values.date_of_exit),
    notice_period_days: values.notice_period_days === "" ? null : Number(values.notice_period_days),
    ...billingPayload(values.billing, values.employment_type),
  };
}

function validate(values: Values, isCreate: boolean, record?: EmployeeRecord): Record<string, string> {
  const errors: Record<string, string> = {};
  if (isLeaving(values.status) && record?.status !== "exited") {
    if (!values.date_of_exit) {
      errors.date_of_exit = "Give the last working day.";
    } else if (values.date_of_exit > todayISO()) {
      errors.date_of_exit = "This day is still ahead: set the status to On notice now, and to Exited on or after it.";
    }
  }
  const code = values.employee_code.trim();
  if (!code) {
    errors.employee_code = "An employee code is required.";
  } else if (code.length > 32) {
    errors.employee_code = "At most 32 characters.";
  } else if (!/^[A-Za-z0-9_\-/]+$/.test(code)) {
    errors.employee_code = "Letters, digits, - _ and / only.";
  }
  if (!values.first_name.trim()) errors.first_name = "A first name is required.";
  if (!EMAIL.test(values.work_email.trim())) errors.work_email = "Enter a valid work email.";
  if (values.personal_email.trim() && !EMAIL.test(values.personal_email.trim())) {
    errors.personal_email = "Enter a valid email, or leave it blank.";
  }
  if (values.notice_period_days !== "") {
    const days = Number(values.notice_period_days);
    if (!Number.isInteger(days) || days < 0 || days > 365) {
      errors.notice_period_days = "Between 0 and 365 days.";
    }
  }
  if (
    values.date_of_joining &&
    values.probation_end_date &&
    values.probation_end_date < values.date_of_joining
  ) {
    errors.probation_end_date = "Probation cannot end before the joining date.";
  }
  if (values.date_of_joining && values.date_of_exit && values.date_of_exit < values.date_of_joining) {
    errors.date_of_exit = "Exit cannot be before joining.";
  }
  Object.assign(errors, billingErrors(values.billing, values.employment_type));
  return errors;
}

/**
 * HR's create and edit form for an employee record.
 *
 * On edit only the fields that changed are sent, so the audit trail shows what
 * actually moved. Transfers and promotions belong in Lifecycle events; this
 * form is for corrections and set-up.
 */
export function EmployeeForm({
  record,
  onSaved,
  onCancel,
}: {
  record?: EmployeeRecord;
  onSaved: (saved: EmployeeRecord) => void;
  onCancel?: () => void;
}) {
  const isCreate = !record;
  const org = useOrgReference();
  const [values, setValues] = useState<Values>(() => toValues(record));
  const [manager, setManager] = useState<PickedEmployee | null>(null);
  const [dotted, setDotted] = useState<PickedEmployee | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [effectiveFrom, setEffectiveFrom] = useState("");
  const customFields = useCustomFields();
  // Once the workspace has grades, a record carries one of them.
  const payGrades = useApiQuery<{ code: string; name: string; active: boolean }[]>("/pay-grades");
  const grades = payGrades.data ?? [];
  const definitions = customFields.data ?? [];
  const [custom, setCustom] = useState<Record<string, unknown>>(() => ({ ...(record?.custom_fields ?? {}) }));

  useEffect(() => {
    if (!record?.manager_id) return;
    get<EmployeeRecord>(`/employees/${record.manager_id}`)
      .then((m) => setManager({ id: m.id, label: `${personName(m)} (${m.employee_code})` }))
      .catch(() => setManager({ id: record.manager_id as string, label: "Current manager" }));
  }, [record?.manager_id]);

  useEffect(() => {
    if (!record?.dotted_line_manager_id) return;
    get<EmployeeRecord>(`/employees/${record.dotted_line_manager_id}`)
      .then((m) => setDotted({ id: m.id, label: `${personName(m)} (${m.employee_code})` }))
      .catch(() => setDotted({ id: record.dotted_line_manager_id as string, label: "Current dotted-line manager" }));
  }, [record?.dotted_line_manager_id]);

  const set = <K extends keyof Values>(key: K, value: Values[K]) => {
    setValues((current) => ({ ...current, [key]: value }));
    // A field's message goes once it is changed; the rest wait for the next save.
    setErrors((current) => {
      if (!(key in current)) return current;
      const next = { ...current };
      delete next[key as string];
      return next;
    });
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const found = validate(values, isCreate, record);
    for (const field of definitions) {
      const value = custom[field.key];
      if (field.is_required && (value === null || value === undefined || value === "" || (Array.isArray(value) && value.length === 0))) {
        found[field.key] = `${field.label} is required.`;
      }
    }
    setErrors(found);
    setServerError(null);
    if (Object.keys(found).length) return;

    const filled = Object.fromEntries(
      Object.entries(custom).filter(
        ([, value]) => value !== null && value !== undefined && value !== "" && !(Array.isArray(value) && value.length === 0),
      ),
    );
    const payload = toPayload(values, manager?.id ?? null, dotted?.id ?? null, record);
    let body: EmployeeInput = payload;
    if (record) {
      const before = toPayload(toValues(record), record.manager_id, record.dotted_line_manager_id ?? null, record);
      body = Object.fromEntries(
        // The code too: sent only when it changed, like every other field.
        Object.entries(payload).filter(
          ([key, value]) => before[key as keyof EmployeeInput] !== value,
        ),
      ) as EmployeeInput;
      if (JSON.stringify(filled) !== JSON.stringify(record.custom_fields ?? {})) body.custom_fields = filled;
      if (Object.keys(body).length === 0) {
        setServerError("Nothing has changed.");
        return;
      }
      if (effectiveFrom) (body as EmployeeInput & { changes_effective_from?: string }).changes_effective_from = effectiveFrom;
    } else {
      delete body.date_of_exit;
      delete body.exit_type;
      body.custom_fields = filled;
    }

    setIsSaving(true);
    try {
      const saved = record
        ? await patch<EmployeeRecord>(`/employees/${record.id}`, body)
        : await post<EmployeeRecord>("/employees", body);
      onSaved(saved);
    } catch (error) {
      setServerError(apiMessage(error, "The record could not be saved."));
    } finally {
      setIsSaving(false);
    }
  };

  const textField = (
    key: Exclude<keyof Values, "billing">,
    label: string,
    options: { type?: string; optional?: boolean; hint?: string; disabled?: boolean } = {},
  ) => (
    <FormField
      htmlFor={`emp-${key}`}
      label={label}
      optional={options.optional}
      hint={options.hint}
      error={errors[key]}
    >
      {options.type === "date" ? (
        <DatePicker
          id={`emp-${key}`}
          value={values[key] as string}
          disabled={options.disabled}
          invalid={Boolean(errors[key])}
          onChange={(value) => set(key, value as never)}
        />
      ) : (
        <Input
          id={`emp-${key}`}
          type={options.type ?? "text"}
          value={values[key]}
          disabled={options.disabled}
          aria-invalid={Boolean(errors[key])}
          onChange={(event) => set(key, event.target.value as never)}
        />
      )}
    </FormField>
  );
  // Leaving now: the record was not already exited and Exited or Abscond is picked.
  const leavingNow = !isCreate && record?.status !== "exited" && isLeaving(values.status);

  return (
    <form onSubmit={submit} className="grid gap-6" noValidate>
      {serverError && (
        <Alert variant="destructive">
          <AlertDescription>{serverError}</AlertDescription>
        </Alert>
      )}

      <section className="grid gap-4">
        <p className="text-sm font-semibold text-foreground">Identity</p>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {textField("employee_code", "Employee code", {
            hint: isCreate
              ? undefined
              : "Must be unique. Punch devices, imports and SSO that match people by code need the new one.",
          })}
          {textField("first_name", "First name")}
          {textField("last_name", "Last name", { optional: true })}
          {textField("display_name", "Display name", { optional: true })}
          {textField("work_email", "Work email", {
            type: "email",
            hint: isCreate ? undefined : "If they sign in with this address, their login moves to the new one.",
          })}
          {textField("personal_email", "Personal email", { type: "email", optional: true })}
          {textField("phone", "Phone", { type: "tel", optional: true })}
          {textField("date_of_birth", "Date of birth", { type: "date", optional: true })}
          <FormField htmlFor="emp-gender" label="Gender" optional>
            <Select value={values.gender} onValueChange={(v) => set("gender", v)}>
              <SelectTrigger id="emp-gender" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>Not recorded</SelectItem>
                {(Object.keys(GENDER) as Gender[]).map((key) => (
                  <SelectItem key={key} value={key}>
                    {GENDER[key]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>
        </div>
      </section>

      <Separator />

      <section className="grid gap-4">
        <p className="text-sm font-semibold text-foreground">Placement</p>
        {!isCreate && (
          <p className="text-xs text-muted-foreground">
            A change to company, project, location, department, manager, designation or grade saved
            here takes effect today and is added to their lifecycle history. For a later date, or one that needs
            approval, raise it under Employees → Lifecycle events.
          </p>
        )}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <FormField htmlFor="emp-entity" label="Legal entity" optional>
            <Select value={values.legal_entity_id} onValueChange={(v) => set("legal_entity_id", v)}>
              <SelectTrigger id="emp-entity" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>None</SelectItem>
                {org.entities.map((e) => (
                  <SelectItem key={e.id} value={e.id}>
                    {e.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>
          <FormField
            htmlFor="emp-project"
            label="Project"
            optional
            hint="A client's project, or Internal. Payroll follows the company, not this."
          >
            <Select value={values.project_id} onValueChange={(v) => set("project_id", v)}>
              <SelectTrigger id="emp-project" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>None</SelectItem>
                {org.projects
                  .filter((p) => p.active || p.id === values.project_id)
                  .map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                      {p.billable || /internal/i.test(p.name) ? "" : " (Internal)"}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </FormField>
          <FormField
            htmlFor="emp-location"
            label="Location"
            optional
            hint="The location's state decides Professional Tax and holidays."
          >
            <Select value={values.location_id} onValueChange={(v) => set("location_id", v)}>
              <SelectTrigger id="emp-location" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>None</SelectItem>
                {org.locations.map((l) => (
                  <SelectItem key={l.id} value={l.id}>
                    {l.name} ({l.state_code})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>
          <FormField htmlFor="emp-department" label="Department" optional>
            <Select value={values.department_id} onValueChange={(v) => set("department_id", v)}>
              <SelectTrigger id="emp-department" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>None</SelectItem>
                {org.departments.map((d) => (
                  <SelectItem key={d.id} value={d.id}>
                    {d.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>
          <FormField htmlFor="emp-manager" label="Manager" optional>
            <EmployeePicker
              id="emp-manager"
              value={manager}
              onChange={setManager}
              excludeId={record?.id}
              placeholder="No manager"
              allowClear
            />
          </FormField>
          <FormField
            htmlFor="emp-dotted"
            label="Dotted-line manager"
            optional
            hint="A project or functional lead. Approvals still go to the manager."
          >
            <EmployeePicker
              id="emp-dotted"
              value={dotted}
              onChange={setDotted}
              excludeId={record?.id}
              placeholder="None"
              allowClear
            />
          </FormField>
          {textField("designation", "Designation", { optional: true })}
          {!isCreate && (
            <FormField
              htmlFor="emp-effective"
              label="Job changes took effect on"
              optional
              hint="For correcting the past. Empty means today; a future change is raised as a lifecycle event."
            >
              <DatePicker id="emp-effective" value={effectiveFrom} onChange={setEffectiveFrom} />
            </FormField>
          )}
          {grades.length > 0 ? (
            <FormField htmlFor="emp-grade" label="Grade" optional error={errors.grade}>
              <Select value={values.grade || NONE} onValueChange={(v) => set("grade", v === NONE ? "" : v)}>
                <SelectTrigger id="emp-grade" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>No grade</SelectItem>
                  {values.grade && !grades.some((g) => g.code === values.grade) && (
                    <SelectItem value={values.grade}>{values.grade} (not in the grade list)</SelectItem>
                  )}
                  {grades.map((g) => (
                    <SelectItem key={g.code} value={g.code}>
                      {g.code} · {g.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
          ) : (
            textField("grade", "Grade", { optional: true })
          )}
        </div>
      </section>

      <Separator />

      <section className="grid gap-4">
        <p className="text-sm font-semibold text-foreground">Employment</p>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <FormField htmlFor="emp-type" label="Employment type">
            <Select
              value={values.employment_type}
              onValueChange={(v) => set("employment_type", v as EmploymentType)}
            >
              <SelectTrigger id="emp-type" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(EMPLOYMENT_TYPE) as EmploymentType[]).map((key) => (
                  <SelectItem key={key} value={key}>
                    {EMPLOYMENT_TYPE[key]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>
          <FormField
            htmlFor="emp-status"
            label="Status"
            hint={
              isCreate
                ? undefined
                : "Exited or Abscond records that they have left. Clearance and a final settlement, if needed, are under Employees → Exits."
            }
          >
            <Select value={values.status} onValueChange={(v) => set("status", v as StatusChoice)}>
              <SelectTrigger id="emp-status" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STATUS_CHOICES
                  // A new record is somebody joining: nobody is created as having left.
                  .filter((choice) => !isCreate || !choice.leaving)
                  .map((choice) => (
                    <SelectItem key={choice.value} value={choice.value}>
                      {choice.label}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </FormField>
          {isConsultant(values.employment_type) && (
            <ConsultantBillingFields
              idPrefix="emp"
              values={values.billing}
              errors={errors}
              onChange={(billing) => set("billing", billing)}
            />
          )}
          {textField("date_of_joining", "Date of joining", { type: "date", optional: true })}
          {textField("probation_end_date", "Probation ends", { type: "date", optional: true })}
          {!isCreate &&
            textField("date_of_exit", leavingNow ? "Last working day" : "Date of exit", {
              type: "date",
              optional: !isLeaving(values.status),
            })}
          {textField("notice_period_days", "Notice period (days)", {
            type: "number",
            optional: true,
          })}
        </div>
        {leavingNow && (
          <Alert variant="warning">
            <AlertDescription>
              Saving marks {personName(record)} as {values.status === "absconding" ? "abscond" : "exited"}
              {values.date_of_exit ? ` with the last working day ${formatDay(values.date_of_exit, true)}` : ""}.
              Their login is switched off, and payroll includes them up to the month of that day, not after.
              If clearance or a final settlement is needed, run it under Employees → Exits.
            </AlertDescription>
          </Alert>
        )}
      </section>

      {definitions.length > 0 && (
        <>
          <Separator />
          <section className="grid gap-4">
            <p className="text-sm font-semibold text-foreground">More details</p>
            <CustomFieldInputs
              fields={definitions}
              values={custom}
              errors={errors}
              onChange={(key, value) => setCustom((current) => ({ ...current, [key]: value }))}
            />
          </section>
        </>
      )}

      <div className="flex justify-end gap-2">
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel} disabled={isSaving}>
            Cancel
          </Button>
        )}
        <Button type="submit" variant="accent" disabled={isSaving}>
          {isSaving && <Loader2 className="animate-spin" />}
          {isCreate ? "Create employee" : "Save changes"}
        </Button>
      </div>
    </form>
  );
}
