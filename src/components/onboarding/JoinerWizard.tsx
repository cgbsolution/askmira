"use client";

import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Copy,
  FileSignature,
  Loader2,
  UserCheck,
  UserPlus,
  X,
} from "lucide-react";
import Link from "next/link";
import React, { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { OffDayPreview } from "@/components/attendance/OffDayCalendar";
import { projectStepOn } from "@/components/attendance/ProjectShiftsCard";
import { weeklyOffLabel } from "@/components/attendance/shared";
import { layersText } from "@/components/time/ProjectHolidayCalendar";
import { DatePicker } from "@/components/common/DatePicker";
import { FormField } from "@/components/common/FormField";
import {
  ChecklistTaskPicker,
  defaultJoinerItems,
  itemsToSend,
} from "@/components/onboarding/ChecklistTaskPicker";
import { LinkedCandidateSearch } from "@/components/onboarding/joining/LinkedCandidateSearch";
import { pluralCount } from "@/components/onboarding/shared";
import {
  type BillingValues,
  ConsultantBillingFields,
  EMPTY_BILLING,
  billingErrors,
  billingPayload,
  isConsultant,
} from "@/components/people/ConsultantBillingFields";
import { InlineProblem } from "@/components/payroll-ops/shared";
import { CustomFieldInputs, useCustomFields } from "@/components/people/CustomFields";
import { EmployeePicker, type PickedEmployee } from "@/components/people/EmployeePicker";
import { EMPLOYMENT_TYPE, GENDER, NONE, apiMessage, fromSelect } from "@/components/people/labels";
import { useOrgReference } from "@/components/people/useOrgReference";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Stepper } from "@/components/ui/stepper";
import { useAuth } from "@/context/AuthContext";
import { useApiQuery } from "@/hooks/useApiQuery";
import { get, post } from "@/lib/api";
import type { Holiday, HolidayCalendar } from "@/lib/types";
import type { ProjectShift, Shift } from "@/lib/types/attendance";
import type { JoiningPrefill, JoiningRequest, LinkedCandidate } from "@/lib/types/joining";
import type {
  JoinerCreated,
  JoinerCreateInput,
  OnboardingTemplate,
} from "@/lib/types/onboarding";
import type { EmploymentType, Gender } from "@/lib/types/people";
import { formatDay, todayISO } from "@/lib/utils";

const STEPS = [
  { title: "Basic details", description: "Who is joining" },
  { title: "Job details", description: "Role and reporting" },
  { title: "Onboarding", description: "Checklist and login" },
];

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CODE = /^[A-Za-z0-9_\-/]+$/;

/** Probation lengths offered, in months; "none" for no probation. */
const PROBATION = ["none", "3", "6", "12"] as const;

/** A checklist is suggested for someone joining within this many days, or later. */
const RECENT_JOINER_DAYS = 30;

export type JoinerValues = Values;

type Values = {
  employee_code: string;
  first_name: string;
  last_name: string;
  gender: string;
  date_of_birth: string;
  work_email: string;
  personal_email: string;
  phone: string;
  date_of_joining: string;
  employment_type: EmploymentType;
  department_id: string;
  project_id: string;
  designation: string;
  location_id: string;
  legal_entity_id: string;
  probation: (typeof PROBATION)[number];
};

const EMPTY: Values = {
  employee_code: "",
  first_name: "",
  last_name: "",
  gender: NONE,
  date_of_birth: "",
  work_email: "",
  personal_email: "",
  phone: "",
  date_of_joining: "",
  employment_type: "full_time",
  department_id: NONE,
  project_id: NONE,
  designation: "",
  location_id: NONE,
  legal_entity_id: NONE,
  probation: "none",
};

/** The same day `months` later, held to the month's end (31 Jan + 1 month = 28 Feb). */
function addMonths(day: string, months: number): string {
  const [y, m, d] = day.split("-").map(Number);
  const lastDay = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  const moved = new Date(Date.UTC(y, m - 1 + months, Math.min(d, lastDay)));
  return moved.toISOString().slice(0, 10);
}

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
}

/**
 * Add a new joiner in three steps — basic details, job details, onboarding —
 * the way HR fills in a joining form. One request creates the record, starts
 * the checklist and gives them a login, so nothing is left half set up.
 */
export function JoinerWizard({
  onCancel,
  onAdded,
  renderDoneActions,
  initial,
  joining = null,
}: {
  /** Fields already known, e.g. a candidate hired in AnytimeHire. */
  initial?: Partial<Values>;
  /** A joining form the person sent back: its basic details are in `initial`,
   *  the rest is copied onto the record when they are added. */
  joining?: JoiningPrefill | null;
  onCancel: () => void;
  /** Fired once the joiner exists, before the done screen shows. */
  onAdded?: (created: JoinerCreated) => void;
  /** The way on from the done screen; `addAnother` starts a fresh form. */
  renderDoneActions: (created: JoinerCreated, addAnother: () => void) => React.ReactNode;
}) {
  const { hasRole, tenant } = useAuth();
  const isAdmin = hasRole("admin");
  const hireLinked = Boolean(tenant?.linked_products?.interview);
  const year = new Date().getFullYear();
  const shifts = useApiQuery<Shift[]>("/attendance/shifts");
  const projectShifts = useApiQuery<ProjectShift[]>("/attendance/project-shifts");
  const calendars = useApiQuery<HolidayCalendar[]>(`/leave/holiday-calendars?year=${year}`);
  // Only the forms sent back: the picker offers nothing else.
  const sentBack = useApiQuery<JoiningRequest[]>("/onboarding/joining-forms?state=submitted");
  const org = useOrgReference();
  const customFields = useCustomFields();
  // Only what the workspace requires is asked here; the rest is on the profile.
  const definitions = (customFields.data ?? []).filter((field) => field.is_required);
  const templates = useApiQuery<OnboardingTemplate[]>("/onboarding/templates");
  const active = useMemo(
    () => (templates.data ?? []).filter((template) => template.active),
    [templates.data],
  );

  const [step, setStep] = useState(0);
  const [values, setValues] = useState<Values>({ ...EMPTY, ...initial });
  const [manager, setManager] = useState<PickedEmployee | null>(null);
  const [custom, setCustom] = useState<Record<string, unknown>>({});
  const [billing, setBilling] = useState<BillingValues>(EMPTY_BILLING);
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [buddy, setBuddy] = useState<PickedEmployee | null>(null);
  // The chosen checklist's tasks HR unticked for this joiner; cleared on a new checklist.
  const [skipTaskIds, setSkipTaskIds] = useState<string[]>([]);
  // What IT hands over, per IT equipment task; starts as Laptop and Charger.
  const [itItems, setItItems] = useState<Record<string, string[]>>({});
  const [createLogin, setCreateLogin] = useState(true);
  const [sendWelcome, setSendWelcome] = useState(true);
  const [notifyManager, setNotifyManager] = useState(false);
  const [notifyActiveEmployees, setNotifyActiveEmployees] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [created, setCreated] = useState<JoinerCreated | null>(null);
  const [shiftId, setShiftId] = useState<string>(NONE);
  const [candidateCode, setCandidateCode] = useState<string | null>(joining?.candidate_code ?? null);
  const [candidate, setCandidate] = useState<LinkedCandidate | null>(null);
  const [form, setForm] = useState<JoiningPrefill | null>(joining);
  const [formPick, setFormPick] = useState<string>(NONE);
  const [fillingForm, setFillingForm] = useState(false);

  // A workspace with one company: every record belongs to it.
  const onlyEntity = org.entities.length === 1 ? org.entities[0].id : null;
  useEffect(() => {
    if (onlyEntity && values.legal_entity_id === NONE) {
      setValues((current) => ({ ...current, legal_entity_id: onlyEntity }));
    }
  }, [onlyEntity, values.legal_entity_id]);

  const set = <K extends keyof Values>(key: K, value: Values[K]) =>
    setValues((current) => ({ ...current, [key]: value }));

  const probationEnd =
    values.date_of_joining && values.probation !== "none"
      ? addMonths(values.date_of_joining, Number(values.probation))
      : null;
  const defaultTemplate = active.find((template) => template.is_default) ?? active[0] ?? null;
  // Untouched, the checklist follows the joining date: a recent or future
  // joiner gets the default one, somebody who joined long ago gets none.
  const recentJoiner =
    !values.date_of_joining || daysBetween(values.date_of_joining, todayISO()) <= RECENT_JOINER_DAYS;
  const chosenId = templateId ?? (recentJoiner && defaultTemplate ? defaultTemplate.id : NONE);
  const chosen = active.find((template) => template.id === chosenId) ?? null;
  const fullName = [values.first_name.trim(), values.last_name.trim()].filter(Boolean).join(" ");

  const validate = (index: number): Record<string, string> => {
    const found: Record<string, string> = {};
    if (index === 0) {
      if (!CODE.test(values.employee_code.trim())) {
        found.employee_code = values.employee_code.trim()
          ? "Letters, digits, - _ and / only."
          : "Give them an employee code.";
      }
      if (!values.first_name.trim()) found.first_name = "A first name is required.";
      if (!EMAIL.test(values.work_email.trim())) found.work_email = "Enter a valid work email.";
      if (values.personal_email.trim() && !EMAIL.test(values.personal_email.trim())) {
        found.personal_email = "Enter a valid email, or leave it blank.";
      }
      if (values.date_of_birth && values.date_of_birth >= todayISO()) {
        found.date_of_birth = "A date of birth has to be in the past.";
      }
    }
    if (index === 1) {
      if (!values.date_of_joining) found.date_of_joining = "Choose the day they join.";
      // With several companies, one has to be chosen: no payroll run pays a
      // person who belongs to none.
      Object.assign(found, billingErrors(billing, values.employment_type));
      if (org.entities.length > 1 && values.legal_entity_id === NONE) {
        found.legal_entity_id = "Choose the company that employs and pays them.";
      }
      for (const field of definitions) {
        const value = custom[field.key];
        const empty =
          value === null ||
          value === undefined ||
          value === "" ||
          (Array.isArray(value) && value.length === 0);
        if (field.is_required && empty) found[field.key] = `${field.label} is required.`;
      }
    }
    return found;
  };

  const next = () => {
    const found = validate(step);
    setErrors(found);
    if (Object.keys(found).length === 0) setStep((current) => current + 1);
  };

  const reset = () => {
    setStep(0);
    setValues({ ...EMPTY, legal_entity_id: onlyEntity ?? NONE });
    setManager(null);
    setCustom({});
    setBilling(EMPTY_BILLING);
    setTemplateId(null);
    setBuddy(null);
    setCreateLogin(true);
    setSendWelcome(true);
    setNotifyManager(false);
    setNotifyActiveEmployees(false);
    setErrors({});
    setServerError(null);
    setCreated(null);
    setShiftId(NONE);
    setCandidateCode(null);
    setCandidate(null);
    setForm(null);
    setFormPick(NONE);
  };

  /**
   * Put what a source knows into the form. `onlyEmpty` leaves anything already
   * there: once a joining form filled the boxes, the joiner's own answers (their
   * name as on their PAN, their current phone) win over AnytimeHire's.
   */
  const fillFrom = (known: Partial<Values>, onlyEmpty = false) =>
    setValues((current) => {
      const next = { ...current };
      for (const [key, value] of Object.entries(known) as [keyof Values, string | undefined][]) {
        const present = String(current[key] ?? "").trim();
        if (value && !(onlyEmpty && present && present !== NONE)) {
          (next as Record<string, string>)[key] = value;
        }
      }
      // The login goes to the work email: suggest the one they gave only when
      // HR has not typed one.
      if (!current.work_email.trim() && known.personal_email) next.work_email = known.personal_email;
      return next;
    });

  const fillFromCandidate = (picked: LinkedCandidate) => {
    fillFrom(
      {
        first_name: picked.first_name,
        last_name: picked.last_name,
        phone: picked.phone ?? undefined,
        personal_email: picked.email,
        designation: picked.job ?? undefined,
        department_id: picked.department_id ?? undefined,
        location_id: picked.location_id ?? undefined,
      },
      form !== null,
    );
    setCandidateCode(picked.candidate_id);
    setErrors({});
    toast.success(
      form
        ? `${picked.candidate_id ?? picked.name} linked. Their joining form's answers were kept; only empty boxes were filled.`
        : `Filled from ${picked.candidate_id ?? picked.name}. Check it and add the rest.`,
    );
  };

  const fillFromForm = async (requestId: string) => {
    setFillingForm(true);
    try {
      const prefill = await get<JoiningPrefill>(`/onboarding/joining-forms/${requestId}/prefill`);
      fillFrom({
        first_name: prefill.first_name ?? undefined,
        last_name: prefill.last_name ?? undefined,
        date_of_birth: prefill.date_of_birth ?? undefined,
        gender: prefill.gender ?? undefined,
        phone: prefill.phone ?? undefined,
        personal_email: prefill.personal_email ?? undefined,
      });
      setForm(prefill);
      if (prefill.candidate_code) setCandidateCode(prefill.candidate_code);
      setErrors({});
    } catch (caught) {
      toast.error(apiMessage(caught, "That joining form could not be used."));
    } finally {
      setFillingForm(false);
    }
  };

  const waitingForms = (sentBack.data ?? []).filter((row) => row.state === "submitted");
  // Shown while the list loads too, so the form below does not jump when it arrives.
  const checkingForms = sentBack.isLoading && sentBack.data === null;
  const activeShifts = (shifts.data ?? []).filter((shift) => shift.active);
  const companyDefault = org.entities.find(
    (entity) => entity.id === values.legal_entity_id,
  )?.default_shift_id;
  const companyShift =
    activeShifts.find((shift) => shift.id === companyDefault) ??
    activeShifts.find((shift) => shift.is_default) ??
    null;
  const projectRow = (projectShifts.data ?? []).find((row) => row.project_id === values.project_id);
  const projectShiftId = projectStepOn(projectRow, values.date_of_joining || todayISO())?.shift_id;
  const projectShift = activeShifts.find((shift) => shift.id === projectShiftId) ?? null;
  // What they work unless one is chosen for them: the project's, else the company's.
  const inheritedShift = projectShift ?? companyShift;
  const chosenShift = activeShifts.find((shift) => shift.id === shiftId) ?? null;
  const projectCalendar =
    values.project_id === NONE
      ? null
      : ((calendars.data ?? []).find((calendar) => calendar.project_id === values.project_id) ?? null);
  // The holidays this person will get: their project's switches, their work
  // location's state, their office and their company, together.
  const joiningYear = Number((values.date_of_joining || todayISO()).slice(0, 4));
  const listed = useApiQuery<Holiday[]>(
    `/leave/holidays?year=${joiningYear}&${values.project_id === NONE ? "scope=company" : `project_id=${values.project_id}`}`,
  );
  const workState =
    org.locations.find((location) => location.id === values.location_id)?.state_code ?? null;
  const theirHolidays = new Set(
    (listed.data ?? [])
      .filter(
        (holiday) =>
          !holiday.is_optional &&
          (!holiday.legal_entity_id || holiday.legal_entity_id === values.legal_entity_id) &&
          (holiday.scope === "national" ||
            (holiday.scope === "state"
              ? holiday.state_code === workState
              : holiday.location_id === values.location_id)),
      )
      .map((holiday) => holiday.holiday_date),
  ).size;
  const layers = projectCalendar ?? { national: true, state: true, own: false };
  const holidayLine = `${layersText(layers)}${layers.state && workState ? ` (${workState})` : ""} · ${theirHolidays} in ${joiningYear}`;

  const selectedLegalEntityId = fromSelect(values.legal_entity_id);
  const selectedLegalEntityName = selectedLegalEntityId
    ? org.entities.find((entity) => entity.id === selectedLegalEntityId)?.name ?? "this legal entity"
    : null;
  const entityRecipients = useApiQuery<{ count: number }>(
    step === 2 && selectedLegalEntityId
      ? `/onboarding/joiners/announcement-count?legal_entity_id=${selectedLegalEntityId}`
      : null,
  );
  const legalEntityCount = entityRecipients.data?.count ?? null;

  const submit = async () => {
    // The stepper can be clicked ahead, so every earlier step is checked again
    // here; the first one with a problem is shown.
    for (const index of [0, 1]) {
      const found = validate(index);
      if (Object.keys(found).length > 0) {
        setErrors(found);
        setStep(index);
        return;
      }
    }
    const text = (value: string) => (value.trim() === "" ? null : value.trim());
    const filled = Object.fromEntries(
      Object.entries(custom).filter(
        ([, value]) =>
          value !== null &&
          value !== undefined &&
          value !== "" &&
          !(Array.isArray(value) && value.length === 0),
      ),
    );
    const input: JoinerCreateInput = {
      employee: {
        employee_code: values.employee_code.trim(),
        first_name: values.first_name.trim(),
        last_name: text(values.last_name),
        work_email: values.work_email.trim(),
        personal_email: text(values.personal_email),
        phone: text(values.phone),
        date_of_birth: text(values.date_of_birth),
        gender: fromSelect(values.gender) as Gender | null,
        legal_entity_id: fromSelect(values.legal_entity_id),
        location_id: fromSelect(values.location_id),
        department_id: fromSelect(values.department_id),
        project_id: fromSelect(values.project_id),
        manager_id: manager?.id ?? null,
        designation: text(values.designation),
        employment_type: values.employment_type,
        date_of_joining: values.date_of_joining,
        probation_end_date: probationEnd,
        ...billingPayload(billing, values.employment_type),
        custom_fields: filled,
      },
      template_id: chosen?.id ?? null,
      buddy_employee_id: chosen ? (buddy?.id ?? null) : null,
      skip_task_ids: chosen
        ? skipTaskIds.filter((id) => chosen.tasks.some((task) => task.id === id))
        : [],
      it_items: chosen
        ? itemsToSend(chosen.tasks, skipTaskIds, { ...defaultJoinerItems(chosen.tasks), ...itItems })
        : undefined,
      create_login: isAdmin && createLogin,
      send_welcome_email: sendWelcome,
      notify_manager: Boolean(manager) && notifyManager,
      notify_active_employees: Boolean(selectedLegalEntityId) && notifyActiveEmployees,
      shift_id: fromSelect(shiftId),
      joining_request_id: form?.request_id ?? null,
      candidate_code: candidateCode,
    };
    setIsSaving(true);
    setServerError(null);
    try {
      const result = await post<JoinerCreated>("/onboarding/joiners", input);
      setCreated(result);
      onAdded?.(result);
    } catch (caught) {
      const message = apiMessage(caught, "The joiner could not be added.");
      // Send them back to the field the server refused, where it can be fixed.
      if (/employee code/i.test(message)) {
        setErrors({ employee_code: message });
        setStep(0);
      } else if (/email/i.test(message)) {
        setErrors({ work_email: message });
        setStep(0);
      } else {
        setServerError(message);
      }
    } finally {
      setIsSaving(false);
    }
  };

  if (created) {
    return <JoinerDone created={created} actions={renderDoneActions(created, reset)} />;
  }

  const textField = (
    key: keyof Values,
    label: string,
    options: { type?: string; optional?: boolean; hint?: string; placeholder?: string } = {},
  ) => (
    <FormField
      htmlFor={`joiner-${key}`}
      label={label}
      optional={options.optional}
      required={!options.optional}
      hint={options.hint}
      error={errors[key]}
    >
      <Input
        id={`joiner-${key}`}
        type={options.type ?? "text"}
        value={values[key]}
        placeholder={options.placeholder}
        aria-invalid={Boolean(errors[key])}
        onChange={(event) => set(key, event.target.value as never)}
      />
    </FormField>
  );

  return (
    <div className="grid gap-6">
      <Stepper steps={STEPS} current={step} onStepClick={(index) => setStep(index)} />

      {step === 0 && (
        <div className="grid gap-4">
          {form ? (
            <Alert>
              <FileSignature />
              <AlertTitle>Filled from the joining form they sent</AlertTitle>
              <AlertDescription className="grid gap-2">
                <span>
                  Check these details and add the rest. When you add them, this is copied onto their record
                  too: {form.copies.filter((line) => !line.startsWith("Not copied")).join(", ") || "nothing more"}
                  {form.documents > 0 ? `, and ${pluralCount(form.documents, "document")} to their vault` : ""}.
                </span>
                {form.copies.filter((line) => line.startsWith("Not copied")).map((line) => (
                  <span key={line} className="text-destructive">
                    {line}
                  </span>
                ))}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-fit"
                  onClick={() => setForm(null)}
                >
                  <X /> Don&apos;t use the joining form
                </Button>
              </AlertDescription>
            </Alert>
          ) : (
            (checkingForms || waitingForms.length > 0) && (
              <div className="grid gap-2 rounded-xl border border-dashed p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                <FormField
                  htmlFor="joiner-form"
                  label="Fill from a joining form"
                  hint={
                    checkingForms
                      ? "Checking for joining forms sent back…"
                      : `${pluralCount(waitingForms.length, "joiner")} sent their joining form back.`
                  }
                >
                  <Select value={formPick} onValueChange={setFormPick} disabled={checkingForms}>
                    <SelectTrigger id="joiner-form" className="w-full">
                      <SelectValue
                        placeholder={checkingForms ? "Checking…" : "Choose a joining form"}
                      />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NONE}>Choose who</SelectItem>
                      {waitingForms.map((row) => (
                        <SelectItem key={row.id} value={row.id}>
                          {row.candidate_name ?? row.candidate_email}
                          {row.candidate_name ? ` (${row.candidate_email})` : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>
                <Button
                  type="button"
                  variant="outline"
                  disabled={checkingForms || formPick === NONE || fillingForm}
                  onClick={() => void fillFromForm(formPick)}
                >
                  {fillingForm || checkingForms ? (
                    <Loader2 className="animate-spin" />
                  ) : (
                    <FileSignature />
                  )}
                  Fill from joining form
                </Button>
              </div>
            )
          )}
        <div className="grid gap-4 sm:grid-cols-2">
          {textField("employee_code", "Employee code", {
            hint: "Letters, digits, - _ and /. It cannot change later.",
            placeholder: "e.g. EMP0042",
          })}
          <FormField
            htmlFor="joiner-candidate"
            label="Candidate ID"
            optional
            className="min-w-0"
            hint={
              hireLinked
                ? candidateCode
                  ? `${candidateCode} is kept on their record.`
                  : "Search AnytimeHire by Candidate ID, name or email."
                : "Link AnytimeHire under Settings → Connectors to search its candidates here."
            }
          >
            {hireLinked ? (
              <div className="grid min-w-0 gap-2">
                <LinkedCandidateSearch id="joiner-candidate" onPick={setCandidate} />
                {candidate && (
                  <div className="flex min-w-0 flex-col gap-2 rounded-lg bg-muted/60 p-2 text-sm sm:flex-row sm:items-center">
                    <span className="min-w-0 flex-1">
                      <span className="font-medium">{candidate.candidate_id ?? "—"}</span> · {candidate.name}
                      <span className="block truncate text-xs text-muted-foreground">
                        {[candidate.job, candidate.email].filter(Boolean).join(" · ")}
                        {candidate.in_directory ? " · already in the directory" : ""}
                      </span>
                    </span>
                    <Button type="button" size="sm" className="shrink-0" onClick={() => fillFromCandidate(candidate)}>
                      <UserCheck /> Fill from candidate
                    </Button>
                  </div>
                )}
              </div>
            ) : (
              <Input id="joiner-candidate" disabled placeholder="AnytimeHire is not linked" />
            )}
          </FormField>
          {textField("first_name", "First name")}
          {textField("last_name", "Last name", { optional: true })}
          <FormField htmlFor="joiner-gender" label="Gender" optional>
            <Select value={values.gender} onValueChange={(v) => set("gender", v)}>
              <SelectTrigger id="joiner-gender" className="w-full">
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
          <FormField
            htmlFor="joiner-dob"
            label="Date of birth"
            optional
            error={errors.date_of_birth}
          >
            <DatePicker
              id="joiner-dob"
              value={values.date_of_birth}
              onChange={(v) => set("date_of_birth", v)}
              max={todayISO()}
              invalid={Boolean(errors.date_of_birth)}
            />
          </FormField>
          {textField("phone", "Mobile number", { type: "tel", optional: true })}
          {textField("work_email", "Work email", {
            type: "email",
            hint: isAdmin ? "Their login is sent here." : undefined,
          })}
          {textField("personal_email", "Personal email", { type: "email", optional: true })}
        </div>
        </div>
      )}

      {step === 1 && (
        <div className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              htmlFor="joiner-doj"
              label="Date of joining"
              required
              hint="Checklist tasks are dated from this day."
              error={errors.date_of_joining}
            >
              <DatePicker
                id="joiner-doj"
                value={values.date_of_joining}
                onChange={(v) => set("date_of_joining", v)}
                invalid={Boolean(errors.date_of_joining)}
              />
            </FormField>
            <FormField htmlFor="joiner-type" label="Employment type">
              <Select
                value={values.employment_type}
                onValueChange={(v) => set("employment_type", v as EmploymentType)}
              >
                <SelectTrigger id="joiner-type" className="w-full">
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
            {isConsultant(values.employment_type) && (
              <ConsultantBillingFields
                idPrefix="joiner"
                values={billing}
                errors={errors}
                onChange={setBilling}
              />
            )}
            {textField("designation", "Designation", { optional: true })}
            <FormField
              htmlFor="joiner-project"
              label="Project"
              optional
              hint="A client's project, or Internal. Payroll follows the company, not this."
            >
              <Select value={values.project_id} onValueChange={(v) => set("project_id", v)}>
                <SelectTrigger id="joiner-project" className="w-full">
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
            <FormField htmlFor="joiner-department" label="Department" optional>
              <Select value={values.department_id} onValueChange={(v) => set("department_id", v)}>
                <SelectTrigger id="joiner-department" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>None</SelectItem>
                  {org.departments.map((department) => (
                    <SelectItem key={department.id} value={department.id}>
                      {department.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
            <FormField htmlFor="joiner-manager" label="Reporting manager" optional>
              <EmployeePicker
                id="joiner-manager"
                value={manager}
                onChange={setManager}
                placeholder="Choose their manager"
                allowClear
              />
            </FormField>
            <FormField
              htmlFor="joiner-location"
              label="Work location"
              optional
              hint="Its state decides Professional Tax and holidays."
            >
              <Select value={values.location_id} onValueChange={(v) => set("location_id", v)}>
                <SelectTrigger id="joiner-location" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>None</SelectItem>
                  {org.locations.map((location) => (
                    <SelectItem key={location.id} value={location.id}>
                      {location.name} ({location.state_code})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
            {org.entities.length > 1 && (
              <FormField
                htmlFor="joiner-entity"
                label="Company"
                required
                error={errors.legal_entity_id}
                hint="Its payroll run pays them, and they see its logo after signing in."
              >
                <Select
                  value={values.legal_entity_id === NONE ? "" : values.legal_entity_id}
                  onValueChange={(v) => set("legal_entity_id", v)}
                >
                  <SelectTrigger
                    id="joiner-entity"
                    className="w-full"
                    aria-invalid={Boolean(errors.legal_entity_id)}
                  >
                    <SelectValue placeholder="Choose a company" />
                  </SelectTrigger>
                  <SelectContent>
                    {org.entities.filter((entity) => entity.is_active).map((entity) => (
                      <SelectItem key={entity.id} value={entity.id}>
                        {entity.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
            )}
            <FormField
              htmlFor="joiner-shift"
              label="Week off"
              hint={
                chosenShift
                  ? `${chosenShift.name}, from their joining date.`
                  : inheritedShift
                    ? `${projectShift ? `${projectRow?.name}'s` : "The company's"}: ${inheritedShift.name} — ${weeklyOffLabel(inheritedShift)} off.`
                    : "The company's work week."
              }
            >
              <Select value={shiftId} disabled={shifts.isLoading} onValueChange={setShiftId}>
                <SelectTrigger id="joiner-shift" className="w-full">
                  <SelectValue placeholder={shifts.isLoading ? "Loading work weeks…" : undefined} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>
                    {projectShift ? "Project's shift" : "Company's work week"}
                  </SelectItem>
                  {activeShifts.map((shift) => (
                    <SelectItem key={shift.id} value={shift.id}>
                      {shift.name} — {weeklyOffLabel(shift)} off
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {(chosenShift ?? inheritedShift) && (
                <OffDayPreview
                  rule={(chosenShift ?? inheritedShift)!}
                  startMonth={values.date_of_joining || undefined}
                />
              )}
            </FormField>
            <FormField
              htmlFor="joiner-holidays"
              label="Holiday calendar"
              hint={
                layers.state && !workState
                  ? "Choose a work location to add its state's holidays."
                  : "From their project, their work location's state and their company."
              }
            >
              <div
                id="joiner-holidays"
                className="flex min-h-11 items-center rounded-lg border border-dashed bg-muted/40 px-3 text-sm"
              >
                {calendars.isLoading || listed.isLoading
                  ? "Loading…"
                  : listed.error
                    ? "The holidays could not be loaded."
                    : holidayLine}
              </div>
            </FormField>
            <FormField
              htmlFor="joiner-probation"
              label="Probation"
              hint={probationEnd ? `Ends ${formatDay(probationEnd, true)}.` : undefined}
            >
              <Select
                value={values.probation}
                onValueChange={(v) => set("probation", v as Values["probation"])}
              >
                <SelectTrigger id="joiner-probation" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No probation</SelectItem>
                  <SelectItem value="3">3 months</SelectItem>
                  <SelectItem value="6">6 months</SelectItem>
                  <SelectItem value="12">12 months</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
          </div>
          {definitions.length > 0 && (
            <div className="grid gap-3 border-t pt-4">
              <p className="text-sm font-semibold">Required by your workspace</p>
              <CustomFieldInputs
                fields={definitions}
                values={custom}
                errors={errors}
                onChange={(key, value) => setCustom((current) => ({ ...current, [key]: value }))}
              />
            </div>
          )}
        </div>
      )}

      {step === 2 && (
        <div className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              htmlFor="joiner-checklist"
              label="Onboarding checklist"
              hint={
                chosen
                  ? `${pluralCount(chosen.task_count - skipTaskIds.length, "task")}, dated from ${formatDay(values.date_of_joining, true)}. The joiner, manager, buddy and task owners are each told what is theirs.`
                  : recentJoiner
                    ? "No checklist: the record is added, nothing else starts."
                    : "They joined a while ago, so no checklist is suggested."
              }
            >
              <Select
                value={chosenId}
                disabled={templates.isLoading}
                onValueChange={(v) => {
                  setTemplateId(v);
                  setSkipTaskIds([]);
                  setItItems({});
                  if (v === NONE) setBuddy(null);
                }}
              >
                <SelectTrigger id="joiner-checklist" className="w-full">
                  <SelectValue placeholder={templates.isLoading ? "Loading checklists…" : undefined} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Don&apos;t start a checklist</SelectItem>
                  {active.map((template) => (
                    <SelectItem key={template.id} value={template.id}>
                      {template.name}
                      {template.is_default ? " (default)" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
            {chosen && (
              <FormField
                htmlFor="joiner-buddy"
                label="Buddy"
                optional
                hint="A colleague who shows them around."
              >
                <EmployeePicker
                  id="joiner-buddy"
                  value={buddy}
                  onChange={setBuddy}
                  placeholder="Choose a buddy"
                  allowClear
                />
              </FormField>
            )}
          </div>

          {chosen && chosen.tasks.length > 0 && (
            <ChecklistTaskPicker
              tasks={chosen.tasks}
              skipped={skipTaskIds}
              onChange={setSkipTaskIds}
              items={{ ...defaultJoinerItems(chosen.tasks), ...itItems }}
              onItemsChange={setItItems}
              idPrefix="joiner-task"
            />
          )}

          {templates.data !== null && active.length === 0 && (
            <p className="text-sm text-muted-foreground">
              There is no onboarding checklist yet.{" "}
              <Link href="/onboarding/templates" className="font-medium text-primary underline">
                Create one under Checklists
              </Link>{" "}
              to give joiners a dated list of tasks.
            </p>
          )}

          <div className="grid gap-3 rounded-xl border p-4">
            <div className="grid gap-1">
              <p className="text-sm font-medium">Joining announcement email</p>
              <p className="text-xs text-muted-foreground">
                Optional. Sends strictly within this workspace and the joiner&apos;s legal entity.
              </p>
            </div>
            <div className="flex items-start gap-3">
              <Checkbox
                id="joiner-notify-manager"
                checked={Boolean(manager) && notifyManager}
                disabled={!manager}
                onCheckedChange={(on) => setNotifyManager(on === true)}
                className="mt-0.5"
              />
              <div className="grid gap-1">
                <Label htmlFor="joiner-notify-manager" className="font-medium">
                  Notify reporting manager
                </Label>
                <p className="text-xs text-muted-foreground">
                  {manager
                    ? `Emails ${manager.label} that the new joiner reports to them.`
                    : "Choose a reporting manager in Job details to enable this."}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Checkbox
                id="joiner-notify-active-employees"
                checked={Boolean(selectedLegalEntityId) && notifyActiveEmployees}
                disabled={!selectedLegalEntityId}
                onCheckedChange={(on) => setNotifyActiveEmployees(on === true)}
                className="mt-0.5"
              />
              <div className="grid gap-1">
                <Label htmlFor="joiner-notify-active-employees" className="font-medium">
                  Notify active employees of this legal entity
                </Label>
                <p className="text-xs text-muted-foreground">
                  {selectedLegalEntityId
                    ? `Emails only active employees under ${selectedLegalEntityName}${
                        legalEntityCount !== null
                          ? ` (${pluralCount(legalEntityCount, "active employee")})`
                          : ""
                      }. Nobody from another legal entity or workspace receives it.`
                    : "Choose a legal entity in Job details to enable this."}
                </p>
              </div>
            </div>
          </div>

          {isAdmin ? (
            <div className="grid gap-3 rounded-xl border p-4">
              <div className="flex items-start gap-3">
                <Checkbox
                  id="joiner-login"
                  checked={createLogin}
                  onCheckedChange={(on) => setCreateLogin(on === true)}
                  className="mt-0.5"
                />
                <div className="grid gap-1">
                  <Label htmlFor="joiner-login" className="font-medium">
                    Give them a login
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    As an employee, at {values.work_email.trim() || "their work email"}. Without
                    one they cannot see their tasks, punch in or apply for leave.
                  </p>
                </div>
              </div>
              {createLogin && (
                <div className="ml-7 flex items-start gap-3">
                  <Checkbox
                    id="joiner-welcome"
                    checked={sendWelcome}
                    onCheckedChange={(on) => setSendWelcome(on === true)}
                    className="mt-0.5"
                  />
                  <div className="grid gap-1">
                    <Label htmlFor="joiner-welcome" className="font-medium">
                      Email them their sign-in details now
                    </Label>
                    <p className="text-xs text-muted-foreground">
                      Where to sign in, a link to set their password, and their checklist.
                      Untick if that mailbox is not live yet.
                    </p>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              An admin gives them a login from their profile once they are added.
            </p>
          )}

          <div className="grid gap-1 rounded-xl bg-muted/60 p-4 text-sm">
            <p className="font-semibold">
              {fullName} · {values.employee_code.trim()}
            </p>
            <p className="text-muted-foreground">
              {[
                values.designation.trim() || null,
                org.departmentName(fromSelect(values.department_id)) !== "—"
                  ? org.departmentName(fromSelect(values.department_id))
                  : null,
                values.date_of_joining ? `joins ${formatDay(values.date_of_joining, true)}` : null,
                manager ? `reports to ${manager.label}` : null,
                chosenShift ? `week off ${weeklyOffLabel(chosenShift)}` : null,
                candidateCode,
                form ? "details from their joining form" : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>

          {serverError && <InlineProblem>{serverError}</InlineProblem>}
        </div>
      )}

      <div className="flex flex-col-reverse gap-2 border-t pt-4 sm:flex-row sm:justify-between">
        <Button
          type="button"
          variant="outline"
          disabled={isSaving}
          onClick={() => (step === 0 ? onCancel() : setStep(step - 1))}
        >
          {step === 0 ? (
            "Cancel"
          ) : (
            <>
              <ArrowLeft /> Back
            </>
          )}
        </Button>
        {step < STEPS.length - 1 ? (
          <Button type="button" onClick={next}>
            Next <ArrowRight />
          </Button>
        ) : (
          <Button type="button" variant="accent" disabled={isSaving} onClick={() => void submit()}>
            {isSaving ? <Loader2 className="animate-spin" /> : <UserPlus />}
            Add joiner
          </Button>
        )}
      </div>
    </div>
  );
}

/** What was done, said plainly — and the one-time password when no email went. */
function JoinerDone({ created, actions }: { created: JoinerCreated; actions: React.ReactNode }) {
  const login = created.login;
  const emailed = login?.welcome_email?.status === "sent" || login?.welcome_email?.status === "queued";

  const copyPassword = async () => {
    if (!login) return;
    try {
      await navigator.clipboard.writeText(login.temporary_password);
      toast.success("Copied. Send it over a channel they already trust.");
    } catch {
      toast.error("Could not copy. Select the password and copy it by hand.");
    }
  };

  return (
    <div className="grid gap-5">
      <div className="flex items-start gap-3">
        <CheckCircle2 className="mt-0.5 size-6 shrink-0 text-success" />
        <div className="grid gap-1">
          <p className="text-base font-semibold">
            {created.employee_name} is added ({created.employee_code})
          </p>
          <ul className="grid gap-0.5 text-sm text-muted-foreground">
            <li>
              {created.status === "pre_joining"
                ? "Pre-joining until their joining date, then active."
                : "Active from today."}
            </li>
            <li>
              {created.checklist_name
                ? `Onboarding started on “${created.checklist_name}”.`
                : "No checklist was started."}
            </li>
            {created.shift_name && <li>Work week: {created.shift_name}, from their joining date.</li>}
            {(created.copied_from_form ?? []).length > 0 && (
              <li>
                From their joining form:{" "}
                {(created.copied_from_form ?? []).filter((line) => !line.startsWith("Not copied")).join(", ")}.
                {(created.copied_from_form ?? [])
                  .filter((line) => line.startsWith("Not copied"))
                  .map((line) => (
                    <span key={line} className="block text-destructive">
                      {line} — add it on their profile.
                    </span>
                  ))}
              </li>
            )}
            <li>
              {login
                ? emailed
                  ? `Login created; sign-in details emailed to ${login.welcome_email?.sent_to}.`
                  : "Login created. Give them the one-time password below."
                : "No login yet."}
            </li>
            {(created.announcement_sent ?? 0) > 0 && (
              <li>
                Joining announcement emailed to{" "}
                {pluralCount(created.announcement_sent ?? 0, "recipient")}.
              </li>
            )}
            {created.announcement_error && (
              <li className="text-destructive">{created.announcement_error}</li>
            )}
          </ul>
        </div>
      </div>

      {login && !emailed && (
        <Alert>
          <AlertTitle>One-time password</AlertTitle>
          <AlertDescription className="grid gap-2">
            <code className="w-fit rounded-md bg-muted px-2 py-1 font-mono text-sm text-foreground">
              {login.temporary_password}
            </code>
            <span>
              Shown once: only its hash is stored. They set their own password when they first
              sign in.
            </span>
            <Button variant="outline" size="sm" className="w-fit" onClick={() => void copyPassword()}>
              <Copy /> Copy password
            </Button>
          </AlertDescription>
        </Alert>
      )}

      <div className="flex flex-col-reverse gap-2 border-t pt-4 sm:flex-row sm:justify-end">
        {actions}
      </div>
    </div>
  );
}
