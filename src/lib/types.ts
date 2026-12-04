/** Shared API types. These mirror the Pydantic schemas in `backend/app/schemas`. */

/**
 * The four login roles. `super_admin` is AskMiraa staff managing the tenants on
 * the platform; the other three belong to one workspace.
 */
export type UserRole = "super_admin" | "admin" | "sub_admin" | "employee";

/**
 * Who a page or an action is for: a login role, or `manager` — anybody with a
 * direct report (`AuthUser.is_manager`). Managing people follows the org chart;
 * it is not a role anybody is given.
 */
export type Audience = UserRole | "manager";

export type EmploymentStatus = "active" | "on_notice" | "on_leave" | "exited" | "pre_joining";

export interface AuthUser {
  id: string;
  tenant_id: string;
  email: string;
  full_name: string;
  phone: string | null;
  role: UserRole;
  is_active: boolean;
  is_email_verified: boolean;
  /** Signed in with a temporary password; the portal asks for a new one first. */
  must_change_password: boolean;
  /** Somebody reports to them, so they see their team's pages and approvals. */
  is_manager: boolean;
  /** The workspace requires two-step sign-in of them and it is not set up yet. */
  two_step_required?: boolean;
  employee_id: string | null;
  /** Their own profile photo, shown in the header and sidebar. */
  photo_url?: string | null;
  last_login_at: string | null;
  created_at: string;
}

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  plan: string;
  data_region: string;
  /** Which modules this workspace has switched on. Drives nav gating. */
  enabled_modules: Record<string, boolean>;
  /**
   * Our separate products linked to this workspace, e.g. `{ interview: true }`.
   * Each replaces a module: its section becomes a launcher.
   */
  linked_products?: Partial<Record<ProductKey, boolean>>;
  /** The largest file anyone here can upload, in MB. An admin sets it; 10 until then. */
  max_upload_mb?: number;
}

/**
 * The company the signed-in person works for: their legal entity's name and
 * logo, the workspace's logo when it has none, the workspace's name when they
 * have no company. Drawn at the top of the navigation.
 */
export interface CompanyBrand {
  name: string;
  /** A path on the API; null shows the name instead. */
  logo_url: string | null;
  legal_entity_id: string | null;
}

/** The separate products a workspace can be linked to. */
export type ProductKey = "interview" | "expense" | "helpdesk" | "saleinx" | "procurement" | "finance";

export interface AuthResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
  user: AuthUser;
  tenant: Tenant;
  company?: CompanyBrand | null;
}

/** An account signed in on this browser, for the account switcher (`GET /auth/accounts`). */
export interface SavedAccount {
  user_id: string;
  full_name: string;
  email: string;
  role: UserRole;
  photo_url: string | null;
  /** The workspace's sign-in slug: `/signin/{workspace}`. */
  workspace: string;
  workspace_name: string;
  logo_url: string | null;
  /** The account this browser is using now. */
  current: boolean;
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
}

export interface EmployeeSummary {
  id: string;
  employee_code: string;
  first_name: string;
  last_name: string | null;
  display_name: string | null;
  work_email: string;
  designation: string | null;
  department_id: string | null;
  location_id?: string | null;
  manager_id: string | null;
  /** A second, dotted-line manager: informational, no approval rights. */
  dotted_line_manager_id?: string | null;
  photo_url: string | null;
  status: EmploymentStatus;
  /** With status exited: how they left ("absconding" shows as Abscond). */
  exit_type?: string | null;
}

/**
 * A colleague found by name to pick — to thank, nominate, ask for feedback or
 * swap a shift with (`GET /employees/colleagues`). Names and titles only: outside
 * HR nobody browses the company, so this is never somebody's record.
 */
export interface Colleague {
  id: string;
  employee_code: string;
  first_name: string;
  last_name: string | null;
  display_name: string | null;
  designation: string | null;
  photo_url: string | null;
}

export interface DashboardSummary {
  greeting_name: string;
  /** HR only: company-wide figures are not for everyone. Null for anybody else. */
  headcount: number | null;
  /** HR only, like `headcount`. */
  new_hires_30d: number | null;
  /** The whole company for HR; for anybody else, their own team. */
  on_leave_today: number;
  pending_approvals: number;
  shoutouts_this_week: number;
  open_tasks: number;
  /** The workspace's local date. */
  today: string;
  upcoming_holidays: { holiday_date: string; name: string }[];
  /** HR only; null when no run exists yet. */
  latest_payroll_run: {
    id: string;
    period_year: number;
    period_month: number;
    status: string;
    employee_count: number;
    total_net: string;
    payment_date: string | null;
  } | null;
  /** HR only, with payroll on: where last month's returns stand. */
  filings: {
    return_type: "pf_ecr" | "esic" | "professional_tax" | "tds_24q";
    period: string;
    status: "generated" | "filed" | "rejected" | "blocked" | null;
    due_on: string | null;
  }[];
}

// ── Time off ───────────────────────────────────────────────────────────────
// Day quantities arrive as decimal strings ("2.50") and stay strings: a
// half-day balance should not pass through a float on its way to the screen.

export type LeaveRequestStatus = "draft" | "pending" | "approved" | "rejected" | "cancelled";

export type AccrualFrequency = "monthly" | "quarterly" | "annual" | "on_joining";

export type HalfDaySession = "first_half" | "second_half";

export type HolidayScope = "national" | "state" | "location";

export interface LeaveType {
  id: string;
  name: string;
  code: string;
  description: string | null;
  is_paid: boolean;
  allows_half_day: boolean;
  requires_document: boolean;
  is_statutory: boolean;
  is_comp_off: boolean;
  /**
   * "holiday" or "week_off": not leave but a paid day off of that kind, asked
   * for the same way. Needs no balance; approval marks the days in attendance.
   */
  marks_day_as?: "holiday" | "week_off" | null;
  is_active: boolean;
}

export interface LeavePolicy {
  id: string;
  leave_type_id: string;
  name: string;
  location_id: string | null;
  grade: string | null;
  /** "female" | "male"; null is everyone. */
  applies_to_gender: "female" | "male" | null;
  annual_quota_days: string;
  accrual_frequency: AccrualFrequency;
  max_carry_forward_days: string;
  max_consecutive_days: number | null;
  min_notice_days: number;
  sandwich_weekends_holidays: boolean;
  effective_from: string;
  effective_to: string | null;
  is_active: boolean;
}

export interface Holiday {
  id: string;
  name: string;
  holiday_date: string;
  state_code: string | null;
  location_id: string | null;
  location_name: string | null;
  scope: HolidayScope;
  /** One company of the group only; null for every legal entity. */
  legal_entity_id?: string | null;
  legal_entity_name?: string | null;
  /** On one project's calendar only; null for the company calendar. */
  project_id?: string | null;
  project_name?: string | null;
  is_optional: boolean;
  /** Unpaid: a day off that is loss of pay unless worked. */
  is_paid?: boolean;
  /** In scope for the viewer's own work location. */
  applies_to_me: boolean;
  /** An optional holiday the viewer opted in to. */
  selected: boolean;
  /**
   * Its day is locked for payroll, or its month's payroll is approved: it can
   * no longer be changed or removed. Worked out for HR only.
   */
  locked?: boolean;
  /**
   * After an add, edit or removal on a day already over: how many people's
   * attendance for that day was worked out again. Null for a future day.
   */
  attendance_recomputed_for?: number | null;
}

/**
 * A span a holiday can no longer be added to, moved into or removed from: an
 * attendance period locked for payroll (every company, `legal_entity_id` null)
 * or a month whose payroll is approved for one company.
 */
export interface HolidayLock {
  start: string;
  end: string;
  legal_entity_id: string | null;
  reason: string;
}

/** What copying holidays onto a project's calendar did. */
export interface HolidayCopyResult {
  copied: number;
  /** The calendar already had a holiday on that date for that place. */
  already_there: number;
  /** Already passed: attendance and payroll may reflect them. */
  past: number;
  /** For another company of the group than the project's. */
  other_company: number;
}

/** Which holidays a project's people get. All off: none. */
export interface HolidayLayers {
  /** The company's holidays with no state or office. */
  national: boolean;
  /** The company's holidays for the state or office each person works in. */
  state: boolean;
  /** The holidays added for this project. */
  own: boolean;
}

/** A holiday calendar: the company's (project_id null) or a project's, with what is on today. */
export interface HolidayCalendar extends HolidayLayers {
  project_id: string | null;
  code: string | null;
  name: string;
  client: string | null;
  active: boolean;
  /** The company of the group that staffs the project. */
  legal_entity_id: string | null;
  /** People on the project who have not left; null for the company calendar. */
  headcount: number | null;
  /** When today's switches were set; null when they never were (all on). */
  since: string | null;
  /** Changes still to come, the earliest first. */
  upcoming: (HolidayLayers & { effective_from: string })[];
  /** People on it (everybody, for the company's) with no work location: no state holidays. */
  without_location: number;
  /** Holidays on this calendar in the year, the company's included where they apply. */
  holiday_count: number;
  /** Of those, the ones added for this project only. */
  own_count: number;
  copied?: HolidayCopyResult | null;
}

export interface OptionalHolidays {
  year: number;
  quota: number;
  chosen: number;
  holidays: Holiday[];
}

/** Unused comp-off at the end of the leave year: carried forward, or lapsed. */
export type CompOffYearEnd = "carry_forward" | "lapse";

export interface LeaveSettings {
  optional_holiday_quota: number;
  comp_off_expiry_days: number;
  /** Set by an admin only. */
  comp_off_year_end: CompOffYearEnd;
  comp_off_leave_type_id: string | null;
  comp_off_leave_type_name: string | null;
  /** Months after joining before anybody earns leave (probation). 0 = from joining. Admin only. */
  probation_months: number;
}

export interface ApprovalStep {
  step: number;
  role: string;
  approver_name: string;
  status: "pending" | "approved" | "rejected" | "skipped";
  decided_by_name: string | null;
  decided_at: string | null;
  note: string | null;
}

export interface LeaveRequest {
  id: string;
  employee_id: string;
  employee_name: string;
  employee_photo_url: string | null;
  leave_type_id: string;
  leave_type_name: string;
  start_date: string;
  end_date: string;
  total_days: string;
  is_half_day: boolean;
  half_day_session: HalfDaySession | null;
  reason: string | null;
  document_url: string | null;
  has_document: boolean;
  status: LeaveRequestStatus;
  approval_chain: ApprovalStep[];
  decided_at: string | null;
  decision_note: string | null;
  created_at: string;
  can_decide: boolean;
  can_cancel: boolean;
  /** In the approvals inbox only. None for Holiday and Week off, which use no balance. */
  balance?: RequestBalance | null;
}

/** The requester's balance of the type asked for, as whoever decides sees it. */
export interface RequestBalance {
  year: number;
  /** What the ledger says today, before this request. */
  available: string;
  /** Their other undecided requests of this type in the same year. */
  other_pending: string;
  /** `available` less this request. */
  after_approval: string;
  projected_carry_forward: string | null;
}

export interface LeaveRequestInput {
  leave_type_id: string;
  start_date: string;
  end_date: string;
  is_half_day: boolean;
  half_day_session?: HalfDaySession | null;
  reason?: string | null;
  document_url?: string | null;
  employee_id?: string | null;
}

export interface LeavePreview {
  total_days: string;
  working_days: number;
  weekly_offs: string[];
  holidays: { date: string; name: string }[];
  sandwiched: string[];
  available_before: string | null;
  pending_days: string | null;
  available_after: string | null;
  projected_carry_forward: string | null;
  approvers: string[];
  allowed: boolean;
  problems: string[];
  warnings: string[];
}

export interface LeaveAttachment {
  document_url: string;
  mime_type: string;
  size_bytes: number;
}

export interface LeaveBalance {
  leave_type_id: string;
  leave_type_name: string;
  leave_type_code: string;
  is_paid: boolean;
  is_statutory: boolean;
  is_comp_off: boolean;
  year: number;
  policy_name: string | null;
  annual_quota_days: string | null;
  accrual_frequency: AccrualFrequency | null;
  opening: string;
  accrued: string;
  carried_forward: string;
  adjusted: string;
  used: string;
  encashed: string;
  pending: string;
  available: string;
  available_after_pending: string;
  /** Still on probation: the day this type starts building up (ISO). Null otherwise. */
  probation_until: string | null;
}

export type ManualAdjustmentKind = "opening" | "credit" | "debit";

/** A leave type, as a column of the team table. */
export interface TeamBalanceColumn {
  leave_type_id: string;
  name: string;
  code: string;
  is_paid: boolean;
  is_statutory: boolean;
  is_comp_off: boolean;
}

export interface TeamBalanceCell {
  leave_type_id: string;
  /** Opening + accrued + carried forward + adjustments. */
  entitled: string;
  used: string;
  encashed: string;
  pending: string;
  available: string;
}

export interface TeamBalanceRow {
  employee_id: string;
  employee_code: string;
  employee_name: string;
  photo_url: string | null;
  designation: string | null;
  department_name: string | null;
  date_of_joining: string | null;
  /** Still on probation: the day leave starts building up (ISO). Null otherwise. */
  probation_until: string | null;
  /** Only the types a policy or a ledger row gives this person. */
  balances: TeamBalanceCell[];
}

/** The team table's probation filter. */
export type ProbationFilter = "only" | "exclude";

export interface TeamBalances {
  year: number;
  /** Every active leave type, so the columns do not move between pages. */
  leave_types: TeamBalanceColumn[];
  /** The workspace's probation before leave builds up (0 = none). */
  probation_months: number;
  /** People in scope still on probation (search applied, probation filter not). */
  on_probation: number;
  items: TeamBalanceRow[];
  total: number;
  page: number;
  page_size: number;
}

export interface BalanceAdjustment {
  id: string;
  employee_id: string;
  leave_type_id: string;
  year: number;
  kind: string;
  days: string;
  reason: string;
  effective_on: string;
  created_at: string;
}

export interface BalanceHistoryEntry {
  on: string;
  kind: string;
  label: string;
  days: string;
  running_balance: string;
  note: string | null;
}

export interface BalanceHistory {
  employee_id: string;
  employee_name: string;
  leave_type_id: string;
  leave_type_name: string;
  year: number;
  entries: BalanceHistoryEntry[];
  available: string;
}

export interface WhoIsOut {
  employee_id: string;
  employee_name: string;
  photo_url: string | null;
  start_date: string;
  end_date: string;
  is_half_day: boolean;
  half_day_session: HalfDaySession | null;
  status: LeaveRequestStatus;
  leave_type_name: string | null;
}

export interface AccrualRun {
  year: number;
  as_of: string;
  balances_updated: number;
}

export interface YearEndRun {
  year: number;
  balances_closed: number;
  days_carried: string;
  days_lapsed: string;
  already_closed: number;
}

export type CompOffStatus = "pending" | "approved" | "rejected" | "cancelled";

export interface CompOffClaim {
  id: string;
  employee_id: string;
  employee_name: string;
  employee_photo_url: string | null;
  worked_date: string;
  worked_day_label: string | null;
  days: string;
  reason: string;
  status: CompOffStatus;
  approver_name: string;
  decided_by_name: string | null;
  decided_at: string | null;
  decision_note: string | null;
  expires_on: string | null;
  created_at: string;
  can_decide: boolean;
  can_cancel: boolean;
}

export interface Shoutout {
  id: string;
  from_employee_id: string;
  to_employee_id: string;
  message: string;
  value_tag: string | null;
  visibility: "company" | "department" | "private";
  is_pinned: boolean;
  points_awarded: number;
  created_at: string;
}
