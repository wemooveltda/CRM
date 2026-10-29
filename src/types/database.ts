// Tipos do banco, escritos a partir de supabase/migrations.
// Quando o projeto Supabase existir, regenere com:
//   npx supabase gen types typescript --project-id <id> --schema public > src/types/database.ts
// e confira se o resultado bate com este arquivo.

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

type Timestamps = { created_at: string; updated_at: string };

export type AppRole = "admin" | "seller";
export type LeadSource = "meta_lead_ads" | "google_ads_lead_form" | "website" | "manual" | "import" | "other";
export type LeadStatus = "open" | "won" | "lost" | "canceled";
export type ActivityType =
  | "call"
  | "whatsapp"
  | "email"
  | "meeting"
  | "note"
  | "stage_change"
  | "owner_change"
  | "task"
  | "quote"
  | "sale"
  | "loss"
  | "reopen"
  | "system";
export type TaskStatus = "pending" | "done" | "canceled";

type ProfileRow = Timestamps & {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  is_active: boolean;
  deactivated_at: string | null;
};

type UserRoleRow = {
  user_id: string;
  role: AppRole;
  granted_by: string | null;
  granted_at: string;
};

type AuditLogRow = {
  id: number;
  occurred_at: string;
  actor_id: string | null;
  action: "insert" | "update" | "delete";
  table_name: string;
  record_id: string | null;
  old_data: Json | null;
  new_data: Json | null;
};

type AppSettingRow = {
  key: string;
  value: Json;
  description: string | null;
  updated_by: string | null;
  updated_at: string;
};

type PipelineStageRow = Timestamps & {
  key: string;
  name: string;
  position: number;
  is_won: boolean;
  is_active: boolean;
};

type LeadFormRow = Timestamps & {
  id: string;
  platform: LeadSource;
  external_form_id: string;
  name: string | null;
  page_id: string | null;
  questions: Json;
};

type LeadRow = Timestamps & {
  id: string;
  full_name: string | null;
  email: string | null;
  phone_raw: string | null;
  phone_e164: string | null;
  document: string | null;
  person_type: "pf" | "pj" | null;
  city: string | null;
  state: string | null;
  source: LeadSource;
  external_id: string | null;
  form_id: string | null;
  campaign_external_id: string | null;
  campaign_name: string | null;
  adset_external_id: string | null;
  adset_name: string | null;
  ad_external_id: string | null;
  ad_name: string | null;
  gclid: string | null;
  gbraid: string | null;
  wbraid: string | null;
  fbclid: string | null;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  utm_term: string | null;
  utm_content: string | null;
  received_at: string;
  owner_id: string | null;
  stage_key: string;
  status: LeadStatus;
  estimated_value: number | null;
  won_value: number | null;
  closed_at: string | null;
  last_contact_at: string | null;
  next_action: string | null;
  next_action_at: string | null;
  lost_reason: string | null;
  notes: string | null;
  vehicle_category: string | null;
  desired_km: string | null;
  contract_term: string | null;
  contract_type: string | null;
  intended_timeframe: string | null;
  is_app_driver: boolean | null;
  is_valid: boolean;
  duplicate_of: string | null;
  created_by: string | null;
};

type LeadFormSubmissionRow = {
  id: string;
  lead_id: string;
  platform: LeadSource;
  external_lead_id: string | null;
  form_id: string | null;
  form_name: string | null;
  submitted_at: string | null;
  campaign_external_id: string | null;
  adset_external_id: string | null;
  ad_external_id: string | null;
  tracking: Json;
  raw_payload: Json;
  answers: Json;
  received_at: string;
};

type LeadFormAnswerRow = {
  id: number;
  submission_id: string;
  position: number;
  question_key: string;
  question_label: string | null;
  answer_values: string[];
  answer_normalized: string | null;
};

type LeadStageHistoryRow = {
  id: number;
  lead_id: string;
  from_stage: string | null;
  to_stage: string;
  changed_by: string | null;
  changed_at: string;
  reason: string | null;
};

type LeadAssignmentRow = {
  id: number;
  lead_id: string;
  from_user: string | null;
  to_user: string | null;
  assigned_by: string | null;
  method: "initial" | "round_robin" | "manual" | "deactivation";
  reason: string | null;
  assigned_at: string;
};

type LeadActivityRow = {
  id: string;
  lead_id: string;
  actor_id: string | null;
  type: ActivityType;
  body: string | null;
  payload: Json;
  occurred_at: string;
  created_at: string;
};

type TaskRow = Timestamps & {
  id: string;
  lead_id: string;
  assignee_id: string;
  title: string;
  description: string | null;
  due_at: string | null;
  status: TaskStatus;
  completed_at: string | null;
  completed_by: string | null;
  created_by: string | null;
};

/** Campos com valor padrão no banco ficam opcionais na inclusão. */
type Insertable<Row, Required extends keyof Row> = Pick<Row, Required> & Partial<Omit<Row, Required>>;

type Table<Row, Insert, Update = Partial<Row>> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

export type Database = {
  public: {
    Tables: {
      profiles: Table<ProfileRow, Insertable<ProfileRow, "id" | "email">, Partial<Pick<ProfileRow, "full_name" | "phone">>>;
      user_roles: Table<UserRoleRow, Insertable<UserRoleRow, "user_id" | "role">>;
      audit_logs: Table<AuditLogRow, never, never>;
      app_settings: Table<AppSettingRow, Insertable<AppSettingRow, "key" | "value">>;
      pipeline_stages: Table<PipelineStageRow, Insertable<PipelineStageRow, "key" | "name" | "position">>;
      lead_forms: Table<LeadFormRow, Insertable<LeadFormRow, "platform" | "external_form_id">>;
      leads: Table<LeadRow, Insertable<LeadRow, "source">>;
      lead_form_submissions: Table<
        LeadFormSubmissionRow,
        Insertable<LeadFormSubmissionRow, "lead_id" | "platform" | "raw_payload">,
        Partial<Pick<LeadFormSubmissionRow, "lead_id">>
      >;
      lead_form_answers: Table<
        LeadFormAnswerRow,
        Insertable<Omit<LeadFormAnswerRow, "id">, "submission_id" | "position" | "question_key" | "answer_values">,
        Partial<Pick<LeadFormAnswerRow, "answer_normalized">>
      >;
      lead_stage_history: Table<LeadStageHistoryRow, never, never>;
      lead_assignments: Table<LeadAssignmentRow, never, never>;
      lead_activities: Table<LeadActivityRow, Insertable<LeadActivityRow, "lead_id" | "type">, never>;
      tasks: Table<TaskRow, Insertable<TaskRow, "lead_id" | "title">>;
    };
    Views: { [_ in never]: never };
    Functions: {
      current_app_role: { Args: Record<string, never>; Returns: AppRole | null };
      is_admin: { Args: Record<string, never>; Returns: boolean };
      is_active_member: { Args: Record<string, never>; Returns: boolean };
      admin_set_user_role: { Args: { target_user: string; new_role: AppRole }; Returns: undefined };
      admin_set_user_active: { Args: { target_user: string; active: boolean }; Returns: undefined };
      admin_update_profile: {
        Args: { target_user: string; new_full_name: string; new_phone: string | null };
        Returns: undefined;
      };
      can_access_lead: { Args: { target_lead: string }; Returns: boolean };
      move_lead_stage: {
        Args: { target_lead: string; new_stage: string; change_reason?: string | null };
        Returns: undefined;
      };
      reassign_lead: {
        Args: { target_lead: string; new_owner: string; change_reason?: string | null };
        Returns: undefined;
      };
    };
    Enums: {
      app_role: AppRole;
      lead_source: LeadSource;
      lead_status: LeadStatus;
      activity_type: ActivityType;
      task_status: TaskStatus;
    };
    CompositeTypes: { [_ in never]: never };
  };
};

export type Tables<T extends keyof Database["public"]["Tables"]> = Database["public"]["Tables"][T]["Row"];
