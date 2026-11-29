/** Joining forms: templates HR keeps, forms sent to new joiners, and their answers. */

export type JoiningFieldType =
  | "text"
  | "long_text"
  | "date"
  | "email"
  | "phone"
  | "number"
  | "choice"
  | "state"
  | "file"
  | "consent";

export interface JoiningField {
  key: string;
  label: string;
  type: JoiningFieldType;
  section: string;
  required: boolean;
  options: string[];
  /** The part of the employee record the answer fills, or null. */
  saves_to: string | null;
  help: string | null;
}

/** A part of the employee record a field can fill. */
export interface JoiningTarget {
  key: string;
  label: string;
  group: string;
  type: JoiningFieldType;
  options: string[];
  /** Several fields may fill it (a document category). */
  many: boolean;
}

export interface JoiningTemplate {
  id: string;
  name: string;
  intro: string | null;
  fields: JoiningField[];
  field_count: number;
  mapped_count: number;
  is_default: boolean;
  active: boolean;
  updated_at: string;
}

export interface JoiningTemplateInput {
  name: string;
  intro: string | null;
  fields: Partial<JoiningField>[];
  is_default: boolean;
  active: boolean;
}

export type JoiningState = "sent" | "expired" | "submitted" | "added" | "cancelled";

export interface JoiningRequest {
  id: string;
  form_name: string;
  candidate_name: string | null;
  candidate_email: string;
  candidate_code: string | null;
  cc_emails: string[];
  state: JoiningState;
  sent_at: string;
  send_count: number;
  expires_at: string;
  submitted_at: string | null;
  added_at: string | null;
  employee_id: string | null;
  employee_code: string | null;
  sent_by: string | null;
  document_count: number;
}

export interface JoiningSent extends JoiningRequest {
  emailed: boolean;
  /** For HR to pass on when no email went. */
  link: string | null;
}

export interface JoiningAnswer {
  key: string;
  label: string;
  section: string;
  type: JoiningFieldType;
  saves_to: string | null;
  value: string | null;
  files: { index: number; file_name: string; size: number; mime_type: string }[];
}

export interface JoiningRequestDetail extends JoiningRequest {
  answers: JoiningAnswer[];
}

export interface JoiningPrefill {
  request_id: string;
  candidate_code: string | null;
  first_name: string | null;
  last_name: string | null;
  date_of_birth: string | null;
  gender: string | null;
  phone: string | null;
  personal_email: string | null;
  /** What else goes onto the record when they are added. */
  copies: string[];
  documents: number;
}

export interface JoiningPublicForm {
  state: "open" | "submitted" | "expired" | "cancelled" | "added";
  company_name: string;
  logo_url: string | null;
  form_name: string;
  intro: string | null;
  candidate_name: string | null;
  candidate_email: string;
  expires_at: string;
  submitted_at: string | null;
  fields: JoiningField[];
  max_file_bytes: number;
  max_files_per_field: number;
}

/** A candidate found in AnytimeHire by Candidate ID, name or email. */
export interface LinkedCandidate {
  ref: string;
  candidate_id: string | null;
  name: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string | null;
  job: string | null;
  status: string | null;
  department: string | null;
  department_id: string | null;
  location: string | null;
  location_id: string | null;
  applied_at: string | null;
  /** Already someone in the directory (by email). */
  in_directory: boolean;
}

export interface LinkedCandidates {
  linked: boolean;
  brand: string;
  candidates: LinkedCandidate[];
  error?: string;
  /** Said when AnytimeHire can only search part of the way (an older version there). */
  notice?: string | null;
}

export const JOINING_STATE: Record<JoiningState, string> = {
  sent: "Waiting for them",
  expired: "Link expired",
  submitted: "Sent back",
  added: "Added",
  cancelled: "Withdrawn",
};

export const FIELD_TYPE_LABEL: Record<JoiningFieldType, string> = {
  text: "Short text",
  long_text: "Long text",
  date: "Date",
  email: "Email",
  phone: "Phone number",
  number: "Number",
  choice: "Choice",
  state: "Indian state",
  file: "Document upload",
  consent: "Tick to confirm",
};
