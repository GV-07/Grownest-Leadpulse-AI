import {
  CalibrationBin,
  EngagementStatus,
  EnquiryCategory,
  LeadFeatures,
  LeadRecord,
  ModelEvaluationMetrics,
  ModelOutput,
  ModelType,
  PriorityTier,
  ScoredLead,
  ShapDriver,
} from '../types/leads';
import { clamp, computeActivityVelocity } from './datasetGenerator';

function sigmoid(z: number): number {
  return 1 / (1 + Math.exp(-z));
}

export interface RawScoringInput extends LeadFeatures {
  enquiry_category: EnquiryCategory;
  days_since_last_activity: number;
}

const CATEGORY_PRIORS: Record<EnquiryCategory, number> = {
  'Enterprise SaaS': 0.22,
  'Cloud Migration': 0.20,
  Consulting: 0.17,
  'Custom Dev': 0.16,
  Support: 0.12,
};

function classifyEngagementAndTier(
  probability: number,
  input: RawScoringInput
): { priorityTier: PriorityTier; engagementStatus: EngagementStatus } {
  let engagementStatus: EngagementStatus;
  if (
    input.days_since_last_activity > 21 &&
    (input.unanswered_followups >= 2 || input.activity_velocity_score < 28)
  ) {
    engagementStatus = 'Dormant / Disengaged';
  } else if (
    input.unanswered_followups >= 2 &&
    (input.avg_call_duration_mins >= 12 ||
      input.message_engagement_rate >= 40 ||
      input.days_since_last_activity >= 10)
  ) {
    engagementStatus = 'At-Risk / Stalled';
  } else if (
    probability >= 0.62 &&
    input.days_since_last_activity <= 10 &&
    input.unanswered_followups <= 1
  ) {
    engagementStatus = 'Active Hot';
  } else if (probability >= 0.32 || input.activity_velocity_score >= 34) {
    engagementStatus = 'Active Warm';
  } else {
    engagementStatus = 'Cold';
  }

  let priorityTier: PriorityTier;
  if (engagementStatus === 'Dormant / Disengaged') {
    priorityTier = 'Dormant';
  } else if (
    probability >= 0.72 ||
    (engagementStatus === 'At-Risk / Stalled' && probability >= 0.52)
  ) {
    priorityTier = 'Critical';
  } else if (probability >= 0.45) {
    priorityTier = 'High';
  } else {
    priorityTier = 'Medium';
  }

  return { priorityTier, engagementStatus };
}

function buildConfidenceBounds(
  probability: number,
  completeness: number
): { ci: [number, number]; uncertaintyFlag: boolean } {
  const uncertaintyFlag = completeness < 50;
  // Sparse history widens confidence interval instead of forcing probability to zero
  const halfWidth =
    completeness >= 80
      ? 0.045
      : completeness >= 50
        ? 0.085
        : 0.145 + ((50 - completeness) / 50) * 0.09;

  const low = Math.round(clamp(probability - halfWidth, 0.01, 0.98) * 1000) / 1000;
  const high = Math.round(clamp(probability + halfWidth, 0.02, 0.99) * 1000) / 1000;
  return { ci: [low, high], uncertaintyFlag };
}

/**
 * Model A: Gradient Boosted Decision Trees (XGBoost Simulation)
 * Captures non-linear interaction thresholds across call duration, response speed,
 * velocity decay, and consecutive unanswered follow-ups.
 */
export function scoreWithXgboost(input: RawScoringInput): ModelOutput {
  const callTree =
    input.avg_call_duration_mins >= 24
      ? 0.88
      : input.avg_call_duration_mins >= 16
        ? 0.48
        : input.avg_call_duration_mins >= 8
          ? 0.02
          : -0.58;

  const responseTree =
    input.avg_response_time_hrs <= 4
      ? 0.64
      : input.avg_response_time_hrs <= 16
        ? 0.24
        : input.avg_response_time_hrs <= 48
          ? -0.22
          : -0.68;

  const engagementTree =
    input.message_engagement_rate >= 70
      ? 0.72
      : input.message_engagement_rate >= 45
        ? 0.28
        : input.message_engagement_rate >= 25
          ? -0.20
          : -0.62;

  const velocityTree =
    input.activity_velocity_score >= 60
      ? 0.68
      : input.activity_velocity_score >= 38
        ? 0.18
        : input.activity_velocity_score >= 18
          ? -0.26
          : -0.64;

  const ghostingTree =
    input.unanswered_followups === 0
      ? 0.42
      : input.unanswered_followups === 1
        ? 0.08
        : input.unanswered_followups === 2
          ? -0.52
          : input.unanswered_followups === 3
            ? -1.08
            : -1.42 - (input.unanswered_followups - 4) * 0.18;

  const recencyTree =
    input.days_since_last_activity <= 4
      ? 0.38
      : input.days_since_last_activity <= 12
        ? 0.06
        : input.days_since_last_activity <= 21
          ? -0.34
          : -0.82;

  // Non-linear interaction boosts (XGBoost depth-3 leaf interactions)
  const synergyCallResponse =
    input.avg_call_duration_mins >= 18 && input.avg_response_time_hrs <= 8 ? 0.68 : 0;
  const synergyHotMomentum =
    input.message_engagement_rate >= 60 && input.days_since_last_activity <= 7 ? 0.46 : 0;
  const categoryTree =
    input.enquiry_category === 'Enterprise SaaS'
      ? 0.24
      : input.enquiry_category === 'Cloud Migration'
        ? 0.18
        : input.enquiry_category === 'Support'
          ? -0.26
          : 0.04;

  const baseLogit = -1.32;
  const rawLogit =
    baseLogit +
    callTree +
    responseTree +
    engagementTree +
    velocityTree +
    ghostingTree +
    recencyTree +
    synergyCallResponse +
    synergyHotMomentum +
    categoryTree;

  let prob = sigmoid(rawLogit);

  // Fairness safeguard: shrink sparse records gently toward category prior rather than extreme penalty
  if (input.data_completeness_score < 50) {
    const prior = CATEGORY_PRIORS[input.enquiry_category];
    const trustWeight = clamp(input.data_completeness_score / 55, 0.35, 0.92);
    prob = prob * trustWeight + prior * (1 - trustWeight);
  }

  prob = Math.round(clamp(prob, 0.015, 0.985) * 1000) / 1000;
  const { ci, uncertaintyFlag } = buildConfidenceBounds(prob, input.data_completeness_score);
  const { priorityTier, engagementStatus } = classifyEngagementAndTier(prob, input);

  // TreeSHAP-style marginal contributions (in probability-point impact approx)
  const scale = prob * (1 - prob);
  const rawDrivers: Array<{ feature: string; label: string; rawValue: string; logitDelta: number }> = [
    {
      feature: 'avg_call_duration_mins',
      label: 'Avg Call Duration',
      rawValue: `${input.avg_call_duration_mins.toFixed(1)} min`,
      logitDelta: callTree + synergyCallResponse * 0.5,
    },
    {
      feature: 'avg_response_time_hrs',
      label: 'Response Speed',
      rawValue: `${input.avg_response_time_hrs.toFixed(1)} hrs`,
      logitDelta: responseTree + synergyCallResponse * 0.5,
    },
    {
      feature: 'message_engagement_rate',
      label: 'Message Engagement',
      rawValue: `${input.message_engagement_rate.toFixed(0)}%`,
      logitDelta: engagementTree + synergyHotMomentum * 0.5,
    },
    {
      feature: 'unanswered_followups',
      label: 'Unanswered Follow-ups',
      rawValue: `${input.unanswered_followups} of ${input.followup_count}`,
      logitDelta: ghostingTree,
    },
    {
      feature: 'activity_velocity_score',
      label: 'Activity Velocity Index',
      rawValue: `${input.activity_velocity_score.toFixed(1)} / 100`,
      logitDelta: velocityTree,
    },
    {
      feature: 'days_since_last_activity',
      label: 'Recency (Days Inactive)',
      rawValue: `${input.days_since_last_activity}d ago`,
      logitDelta: recencyTree + synergyHotMomentum * 0.5,
    },
    {
      feature: 'enquiry_category',
      label: 'Enquiry Category Fit',
      rawValue: input.enquiry_category,
      logitDelta: categoryTree,
    },
  ];

  const shapDrivers: ShapDriver[] = rawDrivers
    .map((d) => {
      const contribution = Math.round(d.logitDelta * Math.max(0.14, scale) * 1000) / 10;
      return {
        feature: d.feature,
        label: d.label,
        rawValue: d.rawValue,
        contribution,
        direction: (contribution >= 0 ? 'positive' : 'negative') as 'positive' | 'negative',
      };
    })
    .sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution));

  return {
    probability: prob,
    confidenceInterval: ci,
    uncertaintyFlag,
    priorityTier,
    engagementStatus,
    shapDrivers,
  };
}

/**
 * Model B: Calibrated Logistic Regression (L2 Regularized + SMOTE Class-Balance Weighting)
 * Linear probability model in standardized features with Platt sigmoid calibration.
 */
export function scoreWithLogReg(input: RawScoringInput): ModelOutput {
  // Standardized feature z-scores relative to population means
  const zCall = (input.avg_call_duration_mins - 14.5) / 10.2;
  const zResp = (input.avg_response_time_hrs - 28.0) / 26.5;
  const zEng = (input.message_engagement_rate - 44.0) / 24.0;
  const zVel = (input.activity_velocity_score - 34.0) / 24.5;
  const zUnans = (input.unanswered_followups - 1.9) / 1.8;
  const zRec = (input.days_since_last_activity - 18.0) / 17.5;

  const wCall = 0.62;
  const wResp = -0.44;
  const wEng = 0.56;
  const wVel = 0.48;
  const wUnans = -0.68;
  const wRec = -0.42;

  const catWeight =
    input.enquiry_category === 'Enterprise SaaS'
      ? 0.18
      : input.enquiry_category === 'Cloud Migration'
        ? 0.12
        : input.enquiry_category === 'Support'
          ? -0.22
          : 0;

  // SMOTE-trained linear score (prior shifted toward 0.50 during balanced training)
  const smoteLinearLogit =
    0.05 +
    wCall * zCall +
    wResp * zResp +
    wEng * zEng +
    wVel * zVel +
    wUnans * zUnans +
    wRec * zRec +
    catWeight;

  // Platt calibration correcting SMOTE 50/50 synthetic balance back to ~18% real prior
  const plattLogit = 0.88 * smoteLinearLogit - 1.46;
  let prob = sigmoid(plattLogit);

  if (input.data_completeness_score < 50) {
    const prior = CATEGORY_PRIORS[input.enquiry_category];
    const trustWeight = clamp(input.data_completeness_score / 55, 0.35, 0.92);
    prob = prob * trustWeight + prior * (1 - trustWeight);
  }

  prob = Math.round(clamp(prob, 0.015, 0.985) * 1000) / 1000;
  const { ci, uncertaintyFlag } = buildConfidenceBounds(prob, input.data_completeness_score);
  const { priorityTier, engagementStatus } = classifyEngagementAndTier(prob, input);

  const scale = prob * (1 - prob);
  const rawDrivers: Array<{ feature: string; label: string; rawValue: string; logitDelta: number }> = [
    {
      feature: 'avg_call_duration_mins',
      label: 'Avg Call Duration',
      rawValue: `${input.avg_call_duration_mins.toFixed(1)} min`,
      logitDelta: wCall * zCall,
    },
    {
      feature: 'avg_response_time_hrs',
      label: 'Response Speed',
      rawValue: `${input.avg_response_time_hrs.toFixed(1)} hrs`,
      logitDelta: wResp * zResp,
    },
    {
      feature: 'message_engagement_rate',
      label: 'Message Engagement',
      rawValue: `${input.message_engagement_rate.toFixed(0)}%`,
      logitDelta: wEng * zEng,
    },
    {
      feature: 'unanswered_followups',
      label: 'Unanswered Follow-ups',
      rawValue: `${input.unanswered_followups} of ${input.followup_count}`,
      logitDelta: wUnans * zUnans,
    },
    {
      feature: 'activity_velocity_score',
      label: 'Activity Velocity Index',
      rawValue: `${input.activity_velocity_score.toFixed(1)} / 100`,
      logitDelta: wVel * zVel,
    },
    {
      feature: 'days_since_last_activity',
      label: 'Recency (Days Inactive)',
      rawValue: `${input.days_since_last_activity}d ago`,
      logitDelta: wRec * zRec,
    },
    {
      feature: 'enquiry_category',
      label: 'Enquiry Category Fit',
      rawValue: input.enquiry_category,
      logitDelta: catWeight,
    },
  ];

  const shapDrivers: ShapDriver[] = rawDrivers
    .map((d) => {
      const contribution = Math.round(d.logitDelta * Math.max(0.14, scale) * 1000) / 10;
      return {
        feature: d.feature,
        label: d.label,
        rawValue: d.rawValue,
        contribution,
        direction: (contribution >= 0 ? 'positive' : 'negative') as 'positive' | 'negative',
      };
    })
    .sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution));

  return {
    probability: prob,
    confidenceInterval: ci,
    uncertaintyFlag,
    priorityTier,
    engagementStatus,
    shapDrivers,
  };
}

export function scoreAllLeads(leads: LeadRecord[]): ScoredLead[] {
  return leads.map((lead) => {
    const xgboost = scoreWithXgboost(lead);
    const logreg = scoreWithLogReg(lead);
    const diff = Math.abs(xgboost.probability - logreg.probability);
    return {
      ...lead,
      xgboost,
      logreg,
      modelAgreement: Math.round((1 - diff) * 1000) / 1000,
      modelDisagreementFlag: diff >= 0.14,
    };
  });
}

export function evaluateModelPerformance(
  leads: ScoredLead[],
  modelId: ModelType,
  threshold = 0.45
): ModelEvaluationMetrics {
  let tp = 0;
  let fp = 0;
  let tn = 0;
  let fn = 0;
  let brierSum = 0;
  let predictedPositives = 0;

  const pairs: Array<{ p: number; y: 0 | 1 }> = [];
  const binSums = Array.from({ length: 10 }, () => ({ pred: 0, actual: 0, count: 0 }));

  for (const lead of leads) {
    const p = lead[modelId].probability;
    const y = lead.actual_converted;
    pairs.push({ p, y });

    brierSum += (p - y) * (p - y);
    const predPos = p >= threshold;
    if (predPos) predictedPositives++;

    if (predPos && y === 1) tp++;
    else if (predPos && y === 0) fp++;
    else if (!predPos && y === 0) tn++;
    else fn++;

    const binIdx = Math.min(9, Math.floor(p * 10));
    binSums[binIdx].pred += p;
    binSums[binIdx].actual += y;
    binSums[binIdx].count += 1;
  }

  const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
  const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
  const f1Score = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
  const accuracy = leads.length > 0 ? (tp + tn) / leads.length : 0;
  const brierScore = leads.length > 0 ? brierSum / leads.length : 0;

  // Compute exact ROC-AUC using Mann-Whitney rank statistic
  pairs.sort((a, b) => a.p - b.p);
  let posCount = 0;
  let negCount = 0;
  let rankSumPos = 0;
  for (let i = 0; i < pairs.length; i++) {
    if (pairs[i].y === 1) {
      posCount++;
      rankSumPos += i + 1;
    } else {
      negCount++;
    }
  }
  const rocAuc =
    posCount > 0 && negCount > 0
      ? (rankSumPos - (posCount * (posCount + 1)) / 2) / (posCount * negCount)
      : 0.5;

  const calibrationCurve: CalibrationBin[] = binSums.map((b, idx) => ({
    binLabel: `${idx * 10}-${(idx + 1) * 10}%`,
    meanPredicted: b.count > 0 ? Math.round((b.pred / b.count) * 1000) / 10 : idx * 10 + 5,
    actualRate: b.count > 0 ? Math.round((b.actual / b.count) * 1000) / 10 : 0,
    count: b.count,
  }));

  return {
    modelId,
    modelName:
      modelId === 'xgboost'
        ? 'Model A · Gradient Boosted Trees (XGBoost)'
        : 'Model B · Calibrated Logistic Regression (L2 + SMOTE)',
    subtitle:
      modelId === 'xgboost'
        ? 'Captures non-linear interaction thresholds & sudden ghosting cliffs'
        : 'Linear L2 baseline with SMOTE weighting & Platt probability calibration',
    precision,
    recall,
    f1Score,
    rocAuc,
    brierScore,
    accuracy,
    predictedPositiveRate: leads.length > 0 ? predictedPositives / leads.length : 0,
    confusionMatrix: { tp, fp, tn, fn },
    calibrationCurve,
  };
}

export interface GhostingSimulationResult {
  baselineOutput: ModelOutput;
  simulatedOutput: ModelOutput;
  baselineVelocity: number;
  simulatedVelocity: number;
  simulatedUnanswered: number;
  simulatedInactiveDays: number;
  trajectory: Array<{
    step: string;
    xgboostProb: number;
    logregProb: number;
    velocity: number;
  }>;
}

export function simulateGhostingDecay(
  lead: ScoredLead,
  addedUnanswered: number,
  addedInactiveDays: number,
  activeModel: ModelType
): GhostingSimulationResult {
  const baselineOutput = lead[activeModel];
  const baselineVelocity = lead.activity_velocity_score;

  const simulatedUnanswered = Math.min(8, lead.unanswered_followups + addedUnanswered);
  const simulatedInactiveDays = lead.days_since_last_activity + addedInactiveDays;
  const simulatedFollowups = Math.min(15, lead.followup_count + addedUnanswered);
  // Engagement rate drops slightly with unanswered attempts
  const decayedEngagement = Math.max(
    5,
    Math.round((lead.message_engagement_rate - addedUnanswered * 4.5) * 10) / 10
  );

  const simulatedVelocity = computeActivityVelocity(
    lead.avg_call_duration_mins,
    decayedEngagement,
    simulatedInactiveDays,
    simulatedUnanswered,
    lead.avg_response_time_hrs + addedInactiveDays * 0.6
  );

  const simInput: RawScoringInput = {
    enquiry_category: lead.enquiry_category,
    avg_call_duration_mins: lead.avg_call_duration_mins,
    avg_response_time_hrs: lead.avg_response_time_hrs + addedInactiveDays * 0.6,
    message_engagement_rate: decayedEngagement,
    followup_count: simulatedFollowups,
    unanswered_followups: simulatedUnanswered,
    activity_velocity_score: simulatedVelocity,
    data_completeness_score: lead.data_completeness_score,
    days_since_last_activity: simulatedInactiveDays,
  };

  const simulatedOutput =
    activeModel === 'xgboost' ? scoreWithXgboost(simInput) : scoreWithLogReg(simInput);

  // Build step-by-step trajectory from +0 to +5 unanswered follow-ups
  const trajectory: GhostingSimulationResult['trajectory'] = [];
  const maxSteps = Math.max(5, addedUnanswered);
  for (let step = 0; step <= maxSteps; step++) {
    const stepDays =
      addedUnanswered > 0
        ? Math.round((step / Math.max(1, addedUnanswered)) * addedInactiveDays)
        : Math.round((step / 5) * addedInactiveDays);
    const stepUnans = Math.min(8, lead.unanswered_followups + step);
    const stepEng = Math.max(5, lead.message_engagement_rate - step * 4.5);
    const stepVel = computeActivityVelocity(
      lead.avg_call_duration_mins,
      stepEng,
      lead.days_since_last_activity + stepDays,
      stepUnans,
      lead.avg_response_time_hrs + stepDays * 0.6
    );
    const stepInput: RawScoringInput = {
      enquiry_category: lead.enquiry_category,
      avg_call_duration_mins: lead.avg_call_duration_mins,
      avg_response_time_hrs: lead.avg_response_time_hrs + stepDays * 0.6,
      message_engagement_rate: stepEng,
      followup_count: Math.min(15, lead.followup_count + step),
      unanswered_followups: stepUnans,
      activity_velocity_score: stepVel,
      data_completeness_score: lead.data_completeness_score,
      days_since_last_activity: lead.days_since_last_activity + stepDays,
    };

    trajectory.push({
      step: step === 0 ? 'Baseline' : `+${step} Unanswered`,
      xgboostProb: Math.round(scoreWithXgboost(stepInput).probability * 1000) / 10,
      logregProb: Math.round(scoreWithLogReg(stepInput).probability * 1000) / 10,
      velocity: stepVel,
    });
  }

  return {
    baselineOutput,
    simulatedOutput,
    baselineVelocity,
    simulatedVelocity,
    simulatedUnanswered,
    simulatedInactiveDays,
    trajectory,
  };
}
