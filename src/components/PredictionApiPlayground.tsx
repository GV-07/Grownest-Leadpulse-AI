import React, { useMemo, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { EnquiryCategory, ModelType } from '../types/leads';
import { computeActivityVelocity } from '../engine/datasetGenerator';
import { scoreWithLogReg, scoreWithXgboost } from '../engine/predictiveModels';

interface PredictionApiPlaygroundProps {
  activeModel: ModelType;
}

export const PredictionApiPlayground: React.FC<PredictionApiPlaygroundProps> = ({
  activeModel,
}) => {
  const [category, setCategory] = useState<EnquiryCategory>('Enterprise SaaS');
  const [callDuration, setCallDuration] = useState<number>(22);
  const [responseTime, setResponseTime] = useState<number>(5.5);
  const [messageEngagement, setMessageEngagement] = useState<number>(74);
  const [followupCount, setFollowupCount] = useState<number>(4);
  const [unansweredFollowups, setUnansweredFollowups] = useState<number>(1);
  const [daysInactive, setDaysInactive] = useState<number>(4);
  const [dataCompleteness, setDataCompleteness] = useState<number>(88);
  const [copiedPayload, setCopiedPayload] = useState(false);

  const applyPreset = (
    preset: 'hot' | 'ghosting' | 'sparse' | 'dormant'
  ) => {
    if (preset === 'hot') {
      setCategory('Enterprise SaaS');
      setCallDuration(28);
      setResponseTime(3.0);
      setMessageEngagement(84);
      setFollowupCount(4);
      setUnansweredFollowups(0);
      setDaysInactive(2);
      setDataCompleteness(94);
    } else if (preset === 'ghosting') {
      setCategory('Cloud Migration');
      setCallDuration(24);
      setResponseTime(18.0);
      setMessageEngagement(52);
      setFollowupCount(7);
      setUnansweredFollowups(4);
      setDaysInactive(16);
      setDataCompleteness(86);
    } else if (preset === 'sparse') {
      setCategory('Consulting');
      setCallDuration(6);
      setResponseTime(9.0);
      setMessageEngagement(50);
      setFollowupCount(1);
      setUnansweredFollowups(0);
      setDaysInactive(3);
      setDataCompleteness(28);
    } else {
      setCategory('Custom Dev');
      setCallDuration(19);
      setResponseTime(14.0);
      setMessageEngagement(44);
      setFollowupCount(6);
      setUnansweredFollowups(3);
      setDaysInactive(29);
      setDataCompleteness(80);
    }
  };

  const { requestJson, responseJson } = useMemo(() => {
    const safeUnanswered = Math.min(unansweredFollowups, followupCount);
    const velocity = computeActivityVelocity(
      callDuration,
      messageEngagement,
      daysInactive,
      safeUnanswered,
      responseTime
    );

    const input = {
      enquiry_category: category,
      avg_call_duration_mins: callDuration,
      avg_response_time_hrs: responseTime,
      message_engagement_rate: messageEngagement,
      followup_count: followupCount,
      unanswered_followups: safeUnanswered,
      activity_velocity_score: velocity,
      data_completeness_score: dataCompleteness,
      days_since_last_activity: daysInactive,
    };

    const output =
      activeModel === 'xgboost' ? scoreWithXgboost(input) : scoreWithLogReg(input);

    let reactivationAction = 'Continue standard AE cadence';
    if (output.engagementStatus === 'Dormant / Disengaged') {
      reactivationAction =
        'Route to LLM Reactivation Studio (value-first executive re-entry)';
    } else if (output.engagementStatus === 'At-Risk / Stalled') {
      reactivationAction =
        'Pause automated follow-ups; send non-pushy diagnostic check-in';
    } else if (output.uncertaintyFlag) {
      reactivationAction =
        'Enrich CRM fields via discovery call before automated tier downgrade';
    } else if (output.engagementStatus === 'Active Hot') {
      reactivationAction = 'Fast-track technical scoping & proposal within 24h';
    }

    const req = {
      endpoint: 'POST /api/v1/predict/lead-score',
      model_pipeline:
        activeModel === 'xgboost'
          ? 'xgboost_tree_ensemble_v1'
          : 'calibrated_logreg_smote_v1',
      point_in_time_cutoff_enforced: true,
      features: {
        enquiry_category: category,
        call_duration_mins: callDuration,
        response_time_hrs: responseTime,
        message_engagement_pct: messageEngagement,
        followup_history: {
          total_followups: followupCount,
          unanswered_followups: safeUnanswered,
          days_since_last_activity: daysInactive,
        },
        data_completeness_pct: dataCompleteness,
      },
    };

    const res = {
      status: 200,
      conversion_probability: Number(output.probability.toFixed(3)),
      confidence_interval_90: output.confidenceInterval,
      priority: output.priorityTier,
      engagement_status: output.engagementStatus,
      computed_activity_velocity: velocity,
      incomplete_data_flag: output.uncertaintyFlag,
      uncertainty_warning: output.uncertaintyFlag
        ? `Sparse historical data (${dataCompleteness}% completeness). Confidence interval widened to avoid penalizing new/incomplete record.`
        : null,
      top_factors: output.shapDrivers.slice(0, 4).map((d) => ({
        feature: d.feature,
        impact_pts: d.contribution,
        direction: d.direction,
      })),
      reactivation_recommendation: reactivationAction,
    };

    return {
      requestJson: JSON.stringify(req, null, 2),
      responseJson: JSON.stringify(res, null, 2),
    };
  }, [
    category,
    callDuration,
    responseTime,
    messageEngagement,
    followupCount,
    unansweredFollowups,
    daysInactive,
    dataCompleteness,
    activeModel,
  ]);

  const handleCopyJson = () => {
    navigator.clipboard.writeText(responseJson);
    setCopiedPayload(true);
    setTimeout(() => setCopiedPayload(false), 1800);
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Raw Feature Inputs */}
        <section className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-lg p-5 space-y-5">
        <div className="border-b border-slate-800 pb-4">
          <h2 className="text-base font-semibold text-slate-100">
            Live Scoring Input Simulator
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Adjust raw feature inputs to inspect real-time JSON scoring and uncertainty flags
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => applyPreset('hot')}
            className="px-2.5 py-1 text-xs bg-slate-950 border border-slate-800 hover:border-slate-700 text-emerald-400 rounded transition-colors"
          >
            Hot Champion
          </button>
          <button
            type="button"
            onClick={() => applyPreset('ghosting')}
            className="px-2.5 py-1 text-xs bg-slate-950 border border-slate-800 hover:border-slate-700 text-amber-400 rounded transition-colors"
          >
            Sudden Ghosting
          </button>
          <button
            type="button"
            onClick={() => applyPreset('sparse')}
            className="px-2.5 py-1 text-xs bg-slate-950 border border-slate-800 hover:border-slate-700 text-indigo-300 rounded transition-colors"
          >
            Sparse New Lead
          </button>
          <button
            type="button"
            onClick={() => applyPreset('dormant')}
            className="px-2.5 py-1 text-xs bg-slate-950 border border-slate-800 hover:border-slate-700 text-slate-300 rounded transition-colors"
          >
            Dormant Account
          </button>
        </div>

        <div className="space-y-4 text-xs">
          <div>
            <label
              htmlFor="api-category"
              className="block font-medium text-slate-300 mb-1.5"
            >
              enquiry_category
            </label>
            <select
              id="api-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as EnquiryCategory)}
              className="w-full bg-slate-950 border border-slate-800 rounded-md px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
            >
              <option value="Enterprise SaaS">Enterprise SaaS</option>
              <option value="Cloud Migration">Cloud Migration</option>
              <option value="Consulting">Consulting</option>
              <option value="Custom Dev">Custom Dev</option>
              <option value="Support">Support</option>
            </select>
          </div>

          <div>
            <div className="flex justify-between mb-1">
              <span className="font-mono text-slate-300">call_duration (mins)</span>
              <span className="font-mono text-indigo-300 tabular-nums">
                {callDuration}m
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={45}
              step={0.5}
              value={callDuration}
              onChange={(e) => setCallDuration(Number(e.target.value))}
              className="w-full accent-indigo-500"
            />
          </div>

          <div>
            <div className="flex justify-between mb-1">
              <span className="font-mono text-slate-300">response_time (hrs)</span>
              <span className="font-mono text-indigo-300 tabular-nums">
                {responseTime}h
              </span>
            </div>
            <input
              type="range"
              min={0.5}
              max={120}
              step={0.5}
              value={responseTime}
              onChange={(e) => setResponseTime(Number(e.target.value))}
              className="w-full accent-indigo-500"
            />
          </div>

          <div>
            <div className="flex justify-between mb-1">
              <span className="font-mono text-slate-300">message_engagement (%)</span>
              <span className="font-mono text-indigo-300 tabular-nums">
                {messageEngagement}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={messageEngagement}
              onChange={(e) => setMessageEngagement(Number(e.target.value))}
              className="w-full accent-indigo-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <div className="flex justify-between mb-1">
                <span className="font-mono text-slate-300">followup_count</span>
                <span className="font-mono text-slate-200 tabular-nums">
                  {followupCount}
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={15}
                step={1}
                value={followupCount}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setFollowupCount(val);
                  if (unansweredFollowups > val) setUnansweredFollowups(val);
                }}
                className="w-full accent-indigo-500"
              />
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <span className="font-mono text-slate-300">unanswered</span>
                <span className="font-mono text-amber-300 tabular-nums">
                  {Math.min(unansweredFollowups, followupCount)}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={Math.min(8, followupCount)}
                step={1}
                value={Math.min(unansweredFollowups, followupCount)}
                onChange={(e) => setUnansweredFollowups(Number(e.target.value))}
                className="w-full accent-indigo-500"
              />
            </div>
          </div>

          <div>
            <div className="flex justify-between mb-1">
              <span className="font-mono text-slate-300">days_since_last_activity</span>
              <span className="font-mono text-indigo-300 tabular-nums">
                {daysInactive}d
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={90}
              step={1}
              value={daysInactive}
              onChange={(e) => setDaysInactive(Number(e.target.value))}
              className="w-full accent-indigo-500"
            />
          </div>

          <div>
            <div className="flex justify-between mb-1">
              <span className="font-mono text-slate-300">data_completeness (%)</span>
              <span
                className={`font-mono tabular-nums ${
                  dataCompleteness < 50 ? 'text-amber-400' : 'text-emerald-400'
                }`}
              >
                {dataCompleteness}%
              </span>
            </div>
            <input
              type="range"
              min={10}
              max={100}
              step={1}
              value={dataCompleteness}
              onChange={(e) => setDataCompleteness(Number(e.target.value))}
              className="w-full accent-indigo-500"
            />
          </div>
        </div>
      </section>

      {/* Right: JSON Request & Live Response */}
      <section className="lg:col-span-7 space-y-5">
        <div className="bg-slate-900 border border-slate-800 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-200">
              REST Request Payload
            </span>
            <span className="text-[11px] font-mono text-indigo-400">
              POST /api/v1/predict/lead-score
            </span>
          </div>
          <pre className="p-4 text-xs font-mono text-slate-300 overflow-x-auto leading-relaxed bg-slate-950/60">
            {requestJson}
          </pre>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-200">
              Live Scoring JSON Response
            </span>
            <button
              type="button"
              onClick={handleCopyJson}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded transition-colors"
            >
              {copiedPayload ? (
                <>
                  <Check className="w-3 h-3 text-emerald-400" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  Copy JSON
                </>
              )}
            </button>
          </div>
          <pre className="p-4 text-xs font-mono text-emerald-300 overflow-x-auto leading-relaxed bg-slate-950/60">
            {responseJson}
          </pre>
        </div>
        </section>
      </div>

      {/* Inline ML Pipeline & Methodology Summary */}
      <section className="bg-slate-900 border border-slate-800 rounded-lg p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-100">
            ML Pipeline &amp; Architecture Documentation
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Point-in-time feature extraction, dual-model scoring logic, and fairness guarantees
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 text-xs leading-relaxed">
          <div className="bg-slate-950/60 border border-slate-800 rounded-lg p-4 space-y-1.5">
            <div className="font-semibold text-indigo-300">Feature Engineering</div>
            <p className="text-slate-300">
              Computes 7 behavioral signals including call duration, response latency, open/reply rate, unanswered follow-ups, completeness %, and exponential velocity decay.
            </p>
          </div>
          <div className="bg-slate-950/60 border border-slate-800 rounded-lg p-4 space-y-1.5">
            <div className="font-semibold text-emerald-400">Dual Model Ensemble</div>
            <p className="text-slate-300">
              Model A (XGBoost Simulation) captures non-linear interaction thresholds; Model B (L2 LogReg) applies SMOTE class-balance weighting and Platt calibration.
            </p>
          </div>
          <div className="bg-slate-950/60 border border-slate-800 rounded-lg p-4 space-y-1.5">
            <div className="font-semibold text-amber-300">Leakage Prevention</div>
            <p className="text-slate-300">
              Enforces strict point-in-time observation cutoffs prior to conversion, excluding post-sale billing, invoicing, and onboarding telemetry.
            </p>
          </div>
          <div className="bg-slate-950/60 border border-slate-800 rounded-lg p-4 space-y-1.5">
            <div className="font-semibold text-slate-100">Sparse Data Fairness</div>
            <p className="text-slate-300">
              Records below 50% completeness trigger <span className="font-mono text-amber-300">incomplete_data_flag: true</span>, widen 90% confidence bounds, and shrink toward category priors.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};
