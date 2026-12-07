export type StageId = "new" | "qualified" | "proposal" | "negotiation" | "won" | "lost";
export type ContactStatus = "lead" | "qualified" | "customer";
export type ActivityType = "note" | "call" | "email" | "stage_change";

export interface Money {
  amount: number;
  currency: "USD";
}

export interface Stage {
  id: StageId;
  label: string;
  default_probability: number;
  is_open: boolean;
}

export interface Organization {
  id: string;
  name: string;
  website: string | null;
  industry: string | null;
  notes: string | null;
  contact_count: number;
  deal_count: number;
  open_deal_count: number;
  open_value: Money;
  created_at: string;
  updated_at: string;
}

export interface Contact {
  id: string;
  first_name: string;
  last_name: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  job_title: string | null;
  organization_id: string;
  organization_name: string;
  status: ContactStatus;
  created_at: string;
  updated_at: string;
}

export interface Deal {
  id: string;
  name: string;
  organization_id: string;
  organization_name: string;
  main_contact_id: string;
  main_contact_name: string;
  main_contact_in_organization: boolean;
  stage: StageId;
  value: Money;
  probability: number;
  expected_revenue: Money;
  close_date: string;
  position: number;
  stage_changed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Activity {
  id: string;
  type: ActivityType;
  contact_id: string | null;
  contact_name: string | null;
  deal_id: string | null;
  deal_name: string | null;
  description: string;
  occurred_at: string;
  follow_up_date: string | null;
  is_follow_up_done: boolean;
  from_stage: StageId | null;
  to_stage: StageId | null;
  created_at: string;
  updated_at: string;
}

export interface DeletionPreview {
  record_type: "organization" | "contact" | "deal";
  record_id: string;
  name: string;
  can_delete: boolean;
  counts: { contacts: number; deals: number; activities: number; activities_kept_on_deals: number };
  blocking_deals: { id: string; name: string }[];
}

export interface DashboardMetrics {
  today: string;
  open_pipeline: { value: Money; count: number };
  expected_revenue: Money;
  revenue_won_this_month: Money;
  revenue_won_last_month: Money;
  revenue_change_pct: number | null;
  deals_won_this_month: number;
  win_rate_90_days: number | null;
  months: { month: string; revenue_won: Money; won_count: number; lost_count: number }[];
  funnel: { stage: StageId; deal_count: number; value: Money; carried_pct: number | null }[];
  pipeline_by_stage: {
    stages: { stage: StageId; deal_count: number; value: Money; expected_revenue: Money }[];
    total: { deal_count: number; value: Money; expected_revenue: Money };
  };
  recent_activities: Activity[];
}

export interface Page<T> {
  data: T[];
  pagination: { next_cursor: string | null; has_more: boolean };
}
