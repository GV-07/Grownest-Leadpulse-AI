import React, { useEffect, useState } from 'react';
import { AlertTriangle, Sparkles, X } from 'lucide-react';
import { ModelType, ScoredLead } from '../types/leads';
import { fetchLeadExplanation, LeadExplanationResponse } from '../services/geminiApi';
import { PriorityBadge, StatusLabel } from './PriorityTag';
import { AiFallbackNotice } from './AiFallbackNotice';

interface LeadDeepDiveDrawerProps {
  lead: ScoredLead | null;
  activeModel: ModelType;
  onClose: () => void;
}

export const LeadDeepDiveDrawer: React.FC<LeadDeepDiveDrawerProps> = ({
  lead,
  activeModel,
  onClose,
}) => {
  const [explanation, setExplanation] = useState<LeadExplanationResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setExplanation(null);
    setError(null);
    setLoading(false);
  }, [lead?.lead_id, activeModel]);

  if (!lead) return null;

  const out = lead[activeModel];
  const otherModel = activeModel === 'xgboost' ? lead.logreg : lead.xgboost;
  const activeModelLabel =
    activeModel === 'xgboost'
      ? 'Model A (XGBoost Simulation)'
      : 'Model B (Calibrated Logistic Regression)';

  const maxAbsShap = Math.max(
    1,
    ...out.shapDrivers.map((d) => Math.abs(d.contribution))
  );

  const handleExplain = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchLeadExplanation(lead, activeModelLabel, out);
      setExplanation(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate explanation.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/75 backdrop-blur-xs">
      <div
        className="fixed inset-0"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside className="relative z-10 w-full max-w-xl bg-slate-900 border-l border-slate-800 h-full overflow-y-auto p-6 flex flex-col gap-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <div className="text-xs text-slate-400 flex items-center gap-2">
              <span className="font-mono text-indigo-400">{lead.lead_id}</span>
              <span aria-hidden="true">·</span>
              <span>{lead.enquiry_category}</span>
              <span aria-hidden="true">·</span>
              <span>{lead.days_since_first_touch}d age</span>
            </div>
            <h2 className="text-lg font-semibold text-slate-100 mt-1">{lead.name}</h2>
            <div className="text-xs text-slate-400 mt-0.5">
              {lead.role} at {lead.company}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="p-1.5 rounded-md text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Score & Dual Model Comparison */}
        <div className="grid grid-cols-2 gap-4">
          <div className="bg-slate-950/60 border border-slate-800 rounded-lg p-4">
            <div className="text-xs text-slate-400">Active Prediction</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-3xl font-semibold font-mono tabular-nums text-slate-100">
                {(out.probability * 100).toFixed(1)}%
              </span>
              <PriorityBadge tier={out.priorityTier} />
            </div>
            <div className="mt-2 text-xs text-slate-400 flex items-center justify-between">
              <StatusLabel status={out.engagementStatus} />
              <span className="font-mono tabular-nums">
                90% CI: {(out.confidenceInterval[0] * 100).toFixed(0)}–
                {(out.confidenceInterval[1] * 100).toFixed(0)}%
              </span>
            </div>
          </div>

          <div className="bg-slate-950/60 border border-slate-800 rounded-lg p-4">
            <div className="text-xs text-slate-400">Cross-Model Agreement</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-3xl font-semibold font-mono tabular-nums text-indigo-300">
                {(lead.modelAgreement * 100).toFixed(1)}%
              </span>
            </div>
            <div className="mt-2 text-xs text-slate-400 tabular-nums">
              {activeModel === 'xgboost' ? 'Model B (LogReg)' : 'Model A (XGBoost)'}:{' '}
              <span className="font-mono text-slate-200">
                {(otherModel.probability * 100).toFixed(1)}%
              </span>
            </div>
          </div>
        </div>

        {/* Uncertainty Guardrail Banner */}
        {out.uncertaintyFlag && (
          <div className="bg-amber-500/10 border border-amber-500/30 rounded-lg p-3.5 flex items-start gap-3">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-200 leading-relaxed">
              <span className="font-semibold">Sparse Historical Record ({lead.data_completeness_score}% completeness):</span>{' '}
              Confidence interval widened and Bayesian category shrinkage applied so incomplete early-stage leads are not unfairly penalized.
            </div>
          </div>
        )}

        {/* Engineered Features Grid */}
        <div>
          <h3 className="text-xs font-semibold text-slate-300 mb-3">
            Point-in-Time Engineered Features
          </h3>
          <div className="grid grid-cols-3 gap-2.5 text-xs">
            <div className="bg-slate-950/50 border border-slate-800 rounded p-2.5">
              <div className="text-slate-400">Avg Call Duration</div>
              <div className="font-mono tabular-nums text-slate-100 font-semibold mt-1">
                {lead.avg_call_duration_mins.toFixed(1)} mins
              </div>
            </div>
            <div className="bg-slate-950/50 border border-slate-800 rounded p-2.5">
              <div className="text-slate-400">Avg Response Time</div>
              <div className="font-mono tabular-nums text-slate-100 font-semibold mt-1">
                {lead.avg_response_time_hrs.toFixed(1)} hrs
              </div>
            </div>
            <div className="bg-slate-950/50 border border-slate-800 rounded p-2.5">
              <div className="text-slate-400">Msg Engagement</div>
              <div className="font-mono tabular-nums text-slate-100 font-semibold mt-1">
                {lead.message_engagement_rate.toFixed(0)}%
              </div>
            </div>
            <div className="bg-slate-950/50 border border-slate-800 rounded p-2.5">
              <div className="text-slate-400">Follow-up History</div>
              <div className="font-mono tabular-nums text-slate-100 font-semibold mt-1">
                {lead.unanswered_followups} / {lead.followup_count} unans.
              </div>
            </div>
            <div className="bg-slate-950/50 border border-slate-800 rounded p-2.5">
              <div className="text-slate-400">Velocity Decay Index</div>
              <div className="font-mono tabular-nums text-slate-100 font-semibold mt-1">
                {lead.activity_velocity_score.toFixed(1)} / 100
              </div>
            </div>
            <div className="bg-slate-950/50 border border-slate-800 rounded p-2.5">
              <div className="text-slate-400">Days Inactive</div>
              <div className="font-mono tabular-nums text-slate-100 font-semibold mt-1">
                {lead.days_since_last_activity} days
              </div>
            </div>
          </div>
        </div>

        {/* SHAP Feature Attribution Bars */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-semibold text-slate-300">
              SHAP-Style Feature Contributions
            </h3>
            <span className="text-[11px] text-slate-400">
              Positive vs. Negative drivers
            </span>
          </div>
          <div className="space-y-2.5">
            {out.shapDrivers.map((driver) => {
              const widthPct = Math.min(
                100,
                Math.max(6, (Math.abs(driver.contribution) / maxAbsShap) * 100)
              );
              const isPos = driver.direction === 'positive';
              return (
                <div key={driver.feature} className="text-xs">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-slate-200">
                      {driver.label}{' '}
                      <span className="text-slate-500 font-mono">({driver.rawValue})</span>
                    </span>
                    <span
                      className={`font-mono tabular-nums font-medium ${
                        isPos ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {isPos ? '+' : ''}
                      {driver.contribution.toFixed(1)} pts
                    </span>
                  </div>
                  <div className="h-2 bg-slate-950 rounded overflow-hidden flex items-center">
                    <div
                      className={`h-full rounded ${
                        isPos ? 'bg-emerald-500/80' : 'bg-rose-500/80'
                      }`}
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Gemini Live Explainability */}
        <div className="border-t border-slate-800 pt-5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-100">
                AI Prediction Explainability
              </h3>
              <p className="text-xs text-slate-400">
                Live Gemini narrative grounded in SHAP attributions
              </p>
            </div>
            <button
              type="button"
              disabled={loading}
              onClick={handleExplain}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {loading ? 'Analyzing...' : 'Explain Score'}
            </button>
          </div>

          {error && (
            <AiFallbackNotice
              message={error}
              onRetry={handleExplain}
              retrying={loading}
            />
          )}

          {loading && (
            <div className="bg-slate-950/60 border border-slate-800 rounded-lg p-4 space-y-2.5">
              <div className="h-3 bg-slate-800 rounded w-3/4" />
              <div className="h-3 bg-slate-800 rounded w-full" />
              <div className="h-3 bg-slate-800 rounded w-2/3" />
            </div>
          )}

          {explanation && !loading && (
            <div className="bg-slate-950/60 border border-slate-800 rounded-lg p-4 space-y-3 text-xs leading-relaxed">
              <div>
                <div className="font-semibold text-slate-200 mb-1">Score Rationale</div>
                <p className="text-slate-300">{explanation.summary}</p>
              </div>
              <div className="pt-2 border-t border-slate-800/80">
                <div className="font-semibold text-amber-300 mb-1">Key Risk / Caveat</div>
                <p className="text-slate-300">{explanation.key_risk}</p>
              </div>
              <div className="pt-2 border-t border-slate-800/80">
                <div className="font-semibold text-emerald-400 mb-1">
                  Recommended Next Action
                </div>
                <p className="text-slate-200">{explanation.recommended_next_step}</p>
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
};
