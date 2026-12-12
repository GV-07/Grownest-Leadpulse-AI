export type EnquiryCategory =
  | 'Enterprise SaaS'
  | 'Consulting'
  | 'Cloud Migration'
  | 'Custom Dev'
  | 'Support';

export type ModelType = 'xgboost' | 'logreg';

export type PriorityTier = 'Critical' | 'High' | 'Medium' | 'Dormant';

export type EngagementStatus =
  | 'Active Hot'
  | 'Active Warm'
  | 'At-Risk / Stalled'
  | 'Dormant / Disengaged'
  | 'Cold';

export type OutreachTone =
  | 'Consultative Advisor'
  | 'Executive ROI Brief'
  | 'Technical Solutions Peer';

export interface LeadFeatures {
  avg_call_duration_mins: number;
  avg_response_time_hrs: number;
  message_engagement_rate: number;
  followup_count: number;
  unanswered_followups: number;
  activity_velocity_score: number;
  data_completeness_score: number;
}

export interface LeadRecord extends LeadFeatures {
  lead_id: string;
  name: string;
  role: string;
  company: string;
  enquiry_category: EnquiryCategory;
  days_since_first_touch: number;
  days_since_last_activity: number;
  actual_converted: 0 | 1;
  point_in_time_cutoff_verified: true;
}

export interface ShapDriver {
  feature: string;
  label: string;
  rawValue: string;
  contribution: number;
  direction: 'positive' | 'negative';
}

export interface ModelOutput {
  probability: number;
  confidenceInterval: [number, number];
  uncertaintyFlag: boolean;
  priorityTier: PriorityTier;
  engagementStatus: EngagementStatus;
  shapDrivers: ShapDriver[];
}

export interface ScoredLead extends LeadRecord {
  xgboost: ModelOutput;
  logreg: ModelOutput;
  modelAgreement: number;
  modelDisagreementFlag: boolean;
}

export interface ConfusionMatrix {
  tp: number;
  fp: number;
  tn: number;
  fn: number;
}

export interface CalibrationBin {
  binLabel: string;
  meanPredicted: number;
  actualRate: number;
  count: number;
}

export interface ModelEvaluationMetrics {
  modelId: ModelType;
  modelName: string;
  subtitle: string;
  precision: number;
  recall: number;
  f1Score: number;
  rocAuc: number;
  brierScore: number;
  accuracy: number;
  predictedPositiveRate: number;
  confusionMatrix: ConfusionMatrix;
  calibrationCurve: CalibrationBin[];
}

export interface ReactivationCampaign {
  recommended_channel: 'Email' | 'WhatsApp' | 'LinkedIn';
  optimal_timing: string;
  subject_or_hook_line: string;
  talking_points: string[];
  outreach_copy: string;
  value_add_hook: string;
  tone_applied: string;
  rationale: string;
}

export interface GhostingStrategyResponse {
  diagnosis: string;
  recommended_wait_window: string;
  recovery_channel: 'Email' | 'LinkedIn' | 'Phone Brief' | 'WhatsApp';
  non_pushy_message: string;
  value_anchor: string;
  escalation_guardrail: string;
}

export interface DispatchLogEntry {
  id: string;
  timestamp: string;
  source: 'Reactivation Studio' | 'Ghosting Simulator';
  leadId: string;
  leadName: string;
  company: string;
  enquiryCategory: string;
  recipientEmail: string;
  channel: string;
  subject: string;
  message: string;
  status: 'Sent' | 'Failed';
  providerMessage?: string;
}
