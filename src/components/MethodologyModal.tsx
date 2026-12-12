import React from 'react';
import { X } from 'lucide-react';

interface MethodologyModalProps {
  open: boolean;
  onClose: () => void;
}

export const MethodologyModal: React.FC<MethodologyModalProps> = ({ open, onClose }) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs">
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />
      <div className="relative z-10 w-full max-w-3xl max-h-[88vh] overflow-y-auto bg-slate-900 border border-slate-800 rounded-lg p-6 space-y-6">
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-100">
              Methodology &amp; System Architecture
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Feature engineering, dual-model calibration, leakage prevention, and fairness safeguards
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close methodology modal"
            className="p-1.5 rounded-md text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs leading-relaxed text-slate-300">
          <div className="bg-slate-950/60 border border-slate-800 rounded-lg p-4 space-y-2">
            <h3 className="text-sm font-semibold text-indigo-300">
              01. Feature Engineering &amp; Velocity Decay
            </h3>
            <p>
              All 5,000 customer records compute seven behavioral features strictly from pre-decision CRM touchpoints: call duration (0–45m), response latency (0.5–120h), message engagement rate (0–100%), follow-up count, unanswered follow-ups, historical completeness, and an exponential Activity Velocity Index.
            </p>
            <p className="font-mono text-[11px] text-slate-400 bg-slate-900 p-2 rounded border border-slate-800">
              velocity = baseSignal × exp(-0.045 × days_inactive) × exp(-0.24 × unanswered)
            </p>
          </div>

          <div className="bg-slate-950/60 border border-slate-800 rounded-lg p-4 space-y-2">
            <h3 className="text-sm font-semibold text-emerald-400">
              02. Dual Predictive Pipelines
            </h3>
            <p>
              <strong>Model A (XGBoost Simulation)</strong> models non-linear leaf thresholds and feature interactions (e.g., long discovery calls paired with rapid responses, and steep probability cliffs after 3+ unanswered touches).
            </p>
            <p>
              <strong>Model B (Calibrated Logistic Regression)</strong> applies L2 regularization over z-standardized features with SMOTE class-balance weighting and Platt sigmoid calibration.
            </p>
          </div>

          <div className="bg-slate-950/60 border border-slate-800 rounded-lg p-4 space-y-2">
            <h3 className="text-sm font-semibold text-amber-300">
              03. Point-in-Time Data Leakage Control
            </h3>
            <p>
              Every record enforces a strict temporal observation cutoff at <span className="font-mono text-slate-200">days_since_last_activity</span> prior to conversion. Post-conversion artifacts—including invoice settlement, contract signature timestamps, seat provisioning, and onboarding telemetry—are excluded from both feature generation and model training.
            </p>
          </div>

          <div className="bg-slate-950/60 border border-slate-800 rounded-lg p-4 space-y-2">
            <h3 className="text-sm font-semibold text-slate-100">
              04. Fairness &amp; Sparse Record Safeguards
            </h3>
            <p>
              New inbound leads or partially enriched CRM entries (<span className="font-mono text-slate-200">data_completeness_score &lt; 50%</span>) are never crushed toward zero. Instead, probabilities are gently regularized toward the enquiry category prior, confidence intervals widen proportionally, and an explicit uncertainty warning alerts analysts to gather more discovery data.
            </p>
          </div>
        </div>

        <div className="flex justify-end pt-2 border-t border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 rounded-md transition-colors"
          >
            Close Reference
          </button>
        </div>
      </div>
    </div>
  );
};
