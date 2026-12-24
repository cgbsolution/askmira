/**
 * Onboarding contracts, matching `app/schemas/onboarding.py` field for field.
 *
 * Progress, overdue counts and each task's phase are computed by the API; the
 * portal never derives one of its own.
 */

import type { EmploymentStatus } from "@/lib/types";
import type { ManagedUserCreated } from "@/lib/types/admin";
import type { EmployeeInput } from "@/lib/types/people";

export type OnboardingOwnerType = "new_joiner" | "manager" | "hr" | "it" | "buddy" | "finance";

export type OnboardingTaskType =
  | "general"
  | "document_upload"
  | "form"
  | "acknowledge_policy"
  | "meeting";

export type OnboardingPlanStatus = "in_progress" | "completed" | "cancelled";

export type OnboardingTaskStatus = "pending" | "done" | "skipped";

/** Where a task sits relative to the joining date. */
export type OnboardingPhase = "pre_joining" | "week_1" | "later";

/** A vault category value (`DocumentCategory`). */
export type OnboardingDocumentType =
  | "id_proof"
  | "address_proof"
  | "education"
  | "experience"
  | "contract"
  | "offer_letter"
  | "policy_ack"
  | "payslip"
  | "tax"
  | "medical"
  | "other";

// ── Checklists ──────────────────────────────────────────────────────────────

export interface TemplateTaskInput {
  title: string;
  description: string | null;
  owner_type: OnboardingOwnerType;
  owner_user_id: string | null;
  due_offset_days: number;
  task_type: OnboardingTaskType;
  document_type: OnboardingDocumentType | null;
  /** A FORM task's statutory form (FORM11_STD, FORM2_STD, FORMF_STD, ESI_DECL_STD). */
  form_code?: string | null;
  is_mandatory: boolean;
}

export interface TemplateInput {
  name: string;
  description: string | null;
  department_id: string | null;
  location_id: string | null;
  active: boolean;
  is_default: boolean;
  tasks: TemplateTaskInput[];
}

export interface OnboardingTemplateTask {
  id: string;
  title: string;
  description: string | null;
  owner_type: OnboardingOwnerType;
  owner_user_id: string | null;
  owner_name: string | null;
  due_offset_days: number;
  task_type: OnboardingTaskType;
  document_type: string | null;
  form_code?: string | null;
  sort_order: number;
  is_mandatory: boolean;
}

export interface OnboardingTemplate {
  id: string;
  name: string;
  description: string | null;
  department_id: string | null;
  department_name: string | null;
  location_id: string | null;
  location_name: string | null;
  active: boolean;
  is_default: boolean;
  task_count: number;
  plan_count: number;
  tasks: OnboardingTemplateTask[];
  created_at: string;
  updated_at: string;
}

// ── Plans ───────────────────────────────────────────────────────────────────

export interface PlanCreateInput {
  employee_id: string;
  template_id: string;
  buddy_employee_id: string | null;
  joining_date: string | null;
  /** The checklist's tasks HR unticked for this joiner (template task ids). */
  skip_task_ids?: string[];
  /** What IT is to hand over, per IT task (template task id): "Laptop", "Charger". */
  it_items?: Record<string, string[]>;
}

/** A new joiner in one go: their record, checklist and login (`POST /onboarding/joiners`). */
export interface JoinerCreateInput {
  employee: EmployeeInput & {
    employee_code: string;
    first_name: string;
    work_email: string;
    date_of_joining: string;
  };
  /** Null adds the person without starting a checklist. */
  template_id: string | null;
  buddy_employee_id: string | null;
  /** The checklist's tasks HR unticked for this joiner (template task ids). */
  skip_task_ids?: string[];
  /** What IT is to hand over, per IT task (template task id). */
  it_items?: Record<string, string[]>;
  /** Admins only. */
  create_login: boolean;
  send_welcome_email: boolean;
  /** Email the joiner's reporting manager (same workspace). */
  notify_manager?: boolean;
  /** Email active employees in the exact same workspace and legal entity. */
  notify_active_employees?: boolean;
  /** Their work week from the joining date; null: the company's. */
  shift_id?: string | null;
  /** A joining form they sent back: fills the rest of the record. */
  joining_request_id?: string | null;
  /** Their AnytimeHire Candidate ID (CAND-00042). */
  candidate_code?: string | null;
}

export interface JoinerCreated {
  employee_id: string;
  employee_code: string;
  employee_name: string;
  status: EmploymentStatus;
  plan_id: string | null;
  checklist_name: string | null;
  /** Carries the one-time password; null when no login was asked for. */
  login: ManagedUserCreated | null;
  /** The work week given, when one was chosen. */
  shift_name?: string | null;
  /** What a joining form filled in, in words ("Addresses", "Not copied: …"). */
  copied_from_form?: string[];
  /** How many joining announcement emails went out (manager / legal entity). */
  announcement_sent?: number;
  /** Set when a requested announcement could not be sent completely. */
  announcement_error?: string | null;
}

export interface PlanProgress {
  total: number;
  done: number;
  skipped: number;
  pending: number;
  overdue: number;
  mandatory_pending: number;
  unassigned: number;
  /** Done or skipped over total, 0-100, rounded down. */
  percent: number;
}

export interface OnboardingPlan {
  id: string;
  employee_id: string;
  employee_name: string;
  employee_code: string;
  employee_status: string;
  designation: string | null;
  department_id: string | null;
  department_name: string | null;
  manager_name: string | null;
  template_id: string | null;
  template_name: string;
  joining_date: string;
  buddy_employee_id: string | null;
  buddy_name: string | null;
  status: OnboardingPlanStatus;
  started_by_name: string | null;
  completed_at: string | null;
  cancelled_at: string | null;
  cancel_reason: string | null;
  progress: PlanProgress;
  created_at: string;
}

export type DocumentVerificationStatus = "not_required" | "pending" | "verified" | "rejected";

export interface OnboardingTask {
  id: string;
  plan_id: string;
  title: string;
  description: string | null;
  owner_type: OnboardingOwnerType;
  assignee_user_id: string | null;
  assignee_name: string | null;
  due_date: string;
  phase: OnboardingPhase;
  is_overdue: boolean;
  task_type: OnboardingTaskType;
  document_type: string | null;
  sort_order: number;
  is_mandatory: boolean;
  status: OnboardingTaskStatus;
  completed_by_name: string | null;
  completed_at: string | null;
  note: string | null;
  document_id: string | null;
  /** A FORM task: the statutory form it generates, and the issued form to sign. */
  form_code?: string | null;
  form_letter_id?: string | null;
  document_title: string | null;
  /** HR's verdict on the uploaded file, from the document vault. */
  document_verification_status?: DocumentVerificationStatus | null;
  /** Why HR rejected it (always given on a rejection). */
  document_verification_note?: string | null;
  /** Whether the caller may mark it done (or upload for it). */
  can_complete: boolean;
  /** Whether the caller may upload a replacement for a document HR rejected. */
  can_reupload?: boolean;
  /** Whether the caller may skip, reassign or re-date it (HR). */
  can_manage: boolean;
  /** An IT task's CGB Helpdesk ticket: sent, failed, or never sent (null). */
  helpdesk_state?: "sent" | "failed" | null;
  /** The ticket's number in the helpdesk, once sent. */
  helpdesk_ticket?: string | null;
  /** Why the helpdesk did not take it. */
  helpdesk_problem?: string | null;
  /** Whether the caller may send it to the helpdesk now (HR). */
  can_send_to_helpdesk?: boolean;
}

export interface OnboardingPlanDetail extends OnboardingPlan {
  tasks: OnboardingTask[];
}

/** A task on somebody else's plan, with whose plan it is. */
export interface MyOnboardingTask extends OnboardingTask {
  employee_id: string;
  employee_name: string;
  employee_code: string;
  designation: string | null;
  joining_date: string;
}

export interface OnboardingMe {
  plan: OnboardingPlanDetail | null;
}

export interface OnboardingNextTask {
  id: string;
  title: string;
  due_date: string;
  is_overdue: boolean;
}

export interface OnboardingSummary {
  has_plan: boolean;
  plan_id: string | null;
  plan_status: OnboardingPlanStatus | null;
  joining_date: string | null;
  progress: PlanProgress | null;
  next_task: OnboardingNextTask | null;
  assigned_pending: number;
  assigned_overdue: number;
  assigned_next: OnboardingNextTask[];
}

export interface TaskUpdateInput {
  assignee_user_id?: string;
  due_date?: string;
}

export interface OnboardingOwnerCandidate {
  user_id: string;
  full_name: string;
  email: string;
  role: string;
}
