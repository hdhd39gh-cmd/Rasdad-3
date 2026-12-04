// أنواع البيانات المطابقة لجداول قاعدة البيانات (supabase/migrations)
export type AppRole = 'owner' | 'coordinator' | 'teacher' | 'supervisor';
export type ReportStatus = 'draft' | 'submitted' | 'under_review' | 'returned' | 'recommended' | 'approved' | 'archived';
export type ProgramStatus = 'draft' | 'assigned' | 'in_progress' | 'executed' | 'archived';
export type PlanStatus = 'draft' | 'pending_approval' | 'approved' | 'archived';
export type ProgramType = 'program' | 'initiative' | 'occasion' | 'competition' | 'campaign' | 'workshop' | 'visit' | 'volunteering' | 'other';
export type ImpactTool = 'survey' | 'observation' | 'pre_post_test' | 'interview' | 'participation_rate' | 'other';
export type IndicatorLevel = 'not_started' | 'in_progress' | 'completed' | 'needs_improvement';
export type Priority = 'low' | 'medium' | 'high';
export type Occasion = 'national' | 'international' | 'religious' | 'school';

export interface Profile {
  id: string; full_name: string; role: AppRole; job_title: string | null; specialty: string | null;
  phone: string | null; email: string | null; employee_no: string | null; is_active: boolean; created_at: string; activated_at?: string | null;
}

export interface SchoolSettings {
  id: 1; platform_name: string; school_name: string; education_admin: string; stage: string; school_type: string;
  current_term_id: string | null; principal_name: string | null; coordinator_name: string | null;
  ministry_logo_path: string | null; school_logo_path: string | null; primary_color: string; accent_color: string;
  max_upload_mb: number; max_video_mb: number; session_timeout_minutes: number; max_login_attempts: number;
  lockout_base_minutes: number; access_code_valid_days: number; report_reminder_days: number;
  pdf_show_stamp: boolean; pdf_show_qr: boolean; pdf_footer_text: string | null; allow_teacher_collab_edit: boolean;
  status_labels: Record<string, string>; program_types: { key: ProgramType; label: string }[];
}

export interface Term { id: string; year_label: string; term_label: string; start_date: string; end_date: string; is_current: boolean; }
export interface Field { id: string; name: string; color: string; description: string | null; sort_order: number; status: string; }

export interface Plan {
  id: string; title: string; plan_type: 'annual' | 'term'; term_id: string | null; year_label: string | null;
  vision: string | null; mission: string | null; general_goal: string | null; detailed_goals: string[];
  field_id: string | null; target_group: string | null; need_addressed: string | null; success_indicators: string[];
  responsible_ids: string[]; resources: string | null; budget: number | null; start_date: string | null; end_date: string | null;
  status: PlanStatus; approved_by: string | null; approved_at: string | null; created_at: string;
}

export interface Program {
  id: string; code: string; title: string; program_type: ProgramType; field_id: string | null; plan_id: string | null; term_id: string | null;
  description: string | null; general_goal: string | null; detailed_goals: string[]; target_group: string | null; stage: string | null;
  grades: string[]; expected_beneficiaries: number | null; start_date: string | null; end_date: string | null; hijri_label: string | null;
  start_time: string | null; location: string | null; duration_label: string | null; resources: string | null; budget: number | null;
  success_indicator: string | null; impact_tool: ImpactTool | null; reference_url: string | null; occasion: Occasion | null;
  is_public: boolean; status: ProgramStatus; priority: Priority; created_at: string; updated_at: string;
}

export interface ProgramRow {
  id: string; code: string; title: string; program_type: ProgramType; status: ProgramStatus; priority: Priority;
  start_date: string | null; end_date: string | null; start_time: string | null; location: string | null; occasion: Occasion | null;
  is_public: boolean; expected_beneficiaries: number | null; reference_url: string | null; plan_id: string | null; term_id: string | null;
  grades: string[]; field_id: string | null; field_name: string | null; field_color: string | null;
  lead_teacher_id: string | null; lead_teacher_name: string | null; report_due_date: string | null; assigned_at: string | null;
  collaborators_count: number; report_id: string | null; report_status: ReportStatus | null; actual_beneficiaries: number | null;
  goals_achievement_pct: number | null; satisfaction: number | null; evidence_count: number; progress: number; is_overdue: boolean;
}

export interface Report {
  id: string; program_id: string; author_id: string; status: ReportStatus; version: number;
  executed_on: string | null; executed_time: string | null; location: string | null; executors: string | null;
  collaborators_text: string | null; target_group: string | null; actual_beneficiaries: number | null;
  objectives: string | null; steps: string | null; activities: string | null; resources_used: string | null;
  results: string | null; strengths: string | null; challenges: string | null; solutions: string | null;
  recommendations: string | null; goals_achievement_pct: number | null; impact_tool: ImpactTool | null;
  pre_score: number | null; post_score: number | null; satisfaction: number | null; declaration: boolean;
  submitted_at: string | null; return_reason: string | null; approved_at: string | null; approved_by: string | null;
  recommended_at: string | null; verification_token: string | null; updated_at: string; created_at: string;
}

export interface ReportRow {
  id: string; program_id: string; author_id: string; status: ReportStatus; version: number; executed_on: string | null;
  actual_beneficiaries: number | null; goals_achievement_pct: number | null; satisfaction: number | null;
  submitted_at: string | null; approved_at: string | null; updated_at: string; return_reason: string | null;
  program_code: string; program_title: string; field_id: string | null; field_name: string | null; grades: string[];
  author_name: string | null; report_due_date: string | null; evidence_count: number;
}

export interface Attachment {
  id: string; report_id: string; kind: 'image' | 'pdf' | 'video' | 'link' | 'document'; storage_path: string | null; url: string | null;
  display_name: string | null; mime_type: string | null; size_bytes: number | null; caption: string | null; sort_order: number; created_at: string;
}

export interface Review {
  id: string; report_id: string; reviewer_id: string | null; reviewer_role: AppRole | null; action: string; notes: string | null; version: number | null; created_at: string;
}
export interface Approval {
  id: string; report_id: string; approver_id: string | null; approver_name: string | null; level: 'coordinator' | 'principal' | 'supervisor';
  decision: string; signature_path: string | null; stamp_path: string | null; notes: string | null; version: number | null; status: string; created_at: string;
}
export interface ReportVersion { id: string; report_id: string; version: number; reason: string; snapshot: Record<string, unknown>; created_at: string; }

export interface NotificationRow { id: string; kind: string; title: string; body: string | null; link: string | null; is_read: boolean; created_at: string; }

export interface Folder { id: string; parent_id: string | null; name: string; description: string | null; icon: string; sort_order: number; teacher_visible: boolean; status: string; }
export interface DocumentRow {
  id: string; folder_id: string | null; teacher_id: string | null; indicator_id: string | null; plan_id: string | null; program_id: string | null;
  title: string; kind: 'file' | 'link'; storage_path: string | null; url: string | null; mime_type: string | null; size_bytes: number | null;
  description: string | null; status: string; created_at: string; created_by: string | null;
}

export interface Indicator {
  id: string; number: string; standard: string | null; domain: string; text: string; requirement: string | null;
  level: IndicatorLevel; progress: number; responsible_id: string | null; due_date: string | null; notes: string | null;
  status: string; updated_at: string; responsible_name?: string | null; evidence_count?: number; programs_count?: number;
}
export interface IndicatorEvidence { id: string; indicator_id: string; title: string; report_id: string | null; attachment_id: string | null; document_id: string | null; url: string | null; created_at: string; }

export interface Measurement {
  id: string; program_id: string; title: string; tool: ImpactTool; pre_score: number | null; post_score: number | null;
  participation_rate: number | null; target_count: number | null; survey_token: string; survey_open: boolean; include_in_report: boolean; notes: string | null; created_at: string;
}
export interface ImpactQuestion { id: string; measurement_id: string; question: string; qtype: 'rating' | 'yesno' | 'text'; sort_order: number; }
export interface ImpactResponse { id: string; measurement_id: string; respondent_type: string; phase: 'pre' | 'post'; answers: Record<string, unknown>; satisfaction: number | null; score: number | null; created_at: string; }

export interface AuditLog { id: number; actor_id: string | null; action: string; table_name: string | null; record_id: string | null; details: Record<string, unknown>; created_at: string; }
export interface AccessCodeMeta { id: string; profile_id: string; code_hint: string; expires_at: string; revoked_at: string | null; last_used_at: string | null; use_count: number; status: string; created_at: string; }
export interface Signature { id: string; profile_id: string; kind: 'signature' | 'stamp'; storage_path: string; label: string | null; is_active: boolean; created_at: string; }
