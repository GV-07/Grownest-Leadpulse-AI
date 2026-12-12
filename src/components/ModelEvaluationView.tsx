import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ModelEvaluationMetrics, ModelType, ScoredLead } from '../types/leads';

interface ModelEvaluationViewProps {
  leads: ScoredLead[];
  xgbMetrics: ModelEvaluationMetrics;
  logregMetrics: ModelEvaluationMetrics;
  activeModel: ModelType;
  onSelectActiveModel: (model: ModelType) => void;
}

export const ModelEvaluationView: React.FC<ModelEvaluationViewProps> = ({
  leads,
  xgbMetrics,
  logregMetrics,
  activeModel,
  onSelectActiveModel,
}) => {
  const comparisonChartData = useMemo(
    () => [
      {
        metric: 'Precision',
        xgboost: Number((xgbMetrics.precision * 100).toFixed(1)),
        logreg: Number((logregMetrics.precision * 100).toFixed(1)),
      },
      {
        metric: 'Recall',
        xgboost: Number((xgbMetrics.recall * 100).toFixed(1)),
        logreg: Number((logregMetrics.recall * 100).toFixed(1)),
      },
      {
        metric: 'F1-Score',
        xgboost: Number((xgbMetrics.f1Score * 100).toFixed(1)),
        logreg: Number((logregMetrics.f1Score * 100).toFixed(1)),
      },
      {
        metric: 'ROC-AUC',
        xgboost: Number((xgbMetrics.rocAuc * 100).toFixed(1)),
        logreg: Number((logregMetrics.rocAuc * 100).toFixed(1)),
      },
      {
        metric: 'Accuracy',
        xgboost: Number((xgbMetrics.accuracy * 100).toFixed(1)),
        logreg: Number((logregMetrics.accuracy * 100).toFixed(1)),
      },
    ],
    [xgbMetrics, logregMetrics]
  );

  const calibrationData = useMemo(
    () =>
      xgbMetrics.calibrationCurve.map((bin, i) => ({
        binLabel: bin.binLabel,
        ideal: i * 10 + 5,
        xgbActual: bin.actualRate,
        logregActual: logregMetrics.calibrationCurve[i]?.actualRate ?? 0,
      })),
    [xgbMetrics, logregMetrics]
  );

  const errorStats = useMemo(() => {
    let disagreements = 0;
    let sparseTotal = 0;
    let sparseConverted = 0;
    let posTotal = 0;
    for (const l of leads) {
      if (l.modelDisagreementFlag) disagreements++;
      if (l.data_completeness_score < 50) {
        sparseTotal++;
        if (l.actual_converted === 1) sparseConverted++;
      }
      if (l.actual_converted === 1) posTotal++;
    }
    return {
      disagreements,
      sparseTotal,
      sparseConvRate: sparseTotal > 0 ? (sparseConverted / sparseTotal) * 100 : 0,
      posRate: leads.length > 0 ? (posTotal / leads.length) * 100 : 0,
    };
  }, [leads]);

  const renderConfusionMatrix = (m: ModelEvaluationMetrics) => {
    const cm = m.confusionMatrix;
    return (
      <div className="bg-slate-900 border border-slate-800 rounded-lg p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-100">{m.modelName}</h3>
            <p className="text-xs text-slate-400 mt-0.5">{m.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={() => onSelectActiveModel(m.modelId)}
            className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
              activeModel === m.modelId
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            {activeModel === m.modelId ? 'Active Model' : 'Set Active'}
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center text-xs">
          <div className="p-2" />
          <div className="p-2 font-medium text-slate-400">Pred: Convert (1)</div>
          <div className="p-2 font-medium text-slate-400">Pred: No Conv (0)</div>

          <div className="p-3 font-medium text-slate-400 text-right flex items-center justify-end">
            Actual: 1
          </div>
          <div className="bg-emerald-500/15 border border-emerald-500/30 rounded p-3">
            <div className="text-[11px] text-emerald-300">True Positive</div>
            <div className="text-lg font-mono font-semibold text-slate-100 tabular-nums mt-0.5">
              {cm.tp.toLocaleString()}
            </div>
          </div>
          <div className="bg-rose-500/10 border border-rose-500/25 rounded p-3">
            <div className="text-[11px] text-rose-300">False Negative</div>
            <div className="text-lg font-mono font-semibold text-slate-100 tabular-nums mt-0.5">
              {cm.fn.toLocaleString()}
            </div>
          </div>

          <div className="p-3 font-medium text-slate-400 text-right flex items-center justify-end">
            Actual: 0
          </div>
          <div className="bg-amber-500/10 border border-amber-500/25 rounded p-3">
            <div className="text-[11px] text-amber-300">False Positive</div>
            <div className="text-lg font-mono font-semibold text-slate-100 tabular-nums mt-0.5">
              {cm.fp.toLocaleString()}
            </div>
          </div>
          <div className="bg-slate-950/70 border border-slate-800 rounded p-3">
            <div className="text-[11px] text-slate-400">True Negative</div>
            <div className="text-lg font-mono font-semibold text-slate-100 tabular-nums mt-0.5">
              {cm.tn.toLocaleString()}
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Side-by-Side Comparison Table */}
      <section className="bg-slate-900 border border-slate-800 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              Dual-Model Predictive Benchmark (n = {leads.length.toLocaleString()})
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Evaluated at decision threshold p &ge; 0.45 with strict point-in-time feature cutoffs
            </p>
          </div>
          <span className="text-xs font-mono text-slate-400 tabular-nums">
            Class Balance: {errorStats.posRate.toFixed(1)}% positive
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 bg-slate-950/50 text-xs font-medium text-slate-400">
                <th className="py-3 px-5">Evaluation Metric</th>
                <th className="py-3 px-4 text-right">Model A · XGBoost Simulation</th>
                <th className="py-3 px-4 text-right">Model B · Calibrated LogReg (SMOTE)</th>
                <th className="py-3 px-5 text-right">Delta (A &minus; B)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-sm">
              {[
                {
                  label: 'Precision',
                  a: xgbMetrics.precision,
                  b: logregMetrics.precision,
                  pct: true,
                  higherBetter: true,
                },
                {
                  label: 'Recall (Sensitivity)',
                  a: xgbMetrics.recall,
                  b: logregMetrics.recall,
                  pct: true,
                  higherBetter: true,
                },
                {
                  label: 'F1-Score',
                  a: xgbMetrics.f1Score,
                  b: logregMetrics.f1Score,
                  pct: true,
                  higherBetter: true,
                },
                {
                  label: 'ROC-AUC',
                  a: xgbMetrics.rocAuc,
                  b: logregMetrics.rocAuc,
                  pct: false,
                  higherBetter: true,
                },
                {
                  label: 'Brier Calibration Score (lower is better)',
                  a: xgbMetrics.brierScore,
                  b: logregMetrics.brierScore,
                  pct: false,
                  higherBetter: false,
                },
              ].map((row) => {
                const diff = row.a - row.b;
                const aWins = row.higherBetter ? diff >= 0 : diff <= 0;
                return (
                  <tr key={row.label} className="hover:bg-slate-800/30">
                    <td className="py-3 px-5 font-medium text-slate-200">
                      {row.label}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-400 font-medium">
                      {row.pct ? `${(row.a * 100).toFixed(1)}%` : row.a.toFixed(4)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-indigo-300">
                      {row.pct ? `${(row.b * 100).toFixed(1)}%` : row.b.toFixed(4)}
                    </td>
                    <td
                      className={`py-3 px-5 text-right font-mono tabular-nums text-xs ${
                        aWins ? 'text-emerald-400' : 'text-amber-300'
                      }`}
                    >
                      {diff >= 0 ? '+' : ''}
                      {row.pct ? `${(diff * 100).toFixed(1)} pts` : diff.toFixed(4)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Metric Comparison Bar + Calibration Curve */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-slate-900 border border-slate-800 rounded-lg p-5">
          <h3 className="text-sm font-semibold text-slate-100">
            Classification Performance Comparison
          </h3>
          <p className="text-xs text-slate-400 mt-0.5 mb-4">
            XGBoost non-linear interaction leaves vs. linear L2 SMOTE baseline (%)
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={comparisonChartData}
                margin={{ top: 8, right: 12, left: 0, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                <XAxis dataKey="metric" stroke="#64748b" fontSize={11} tickLine={false} />
                <YAxis domain={[0, 100]} stroke="#64748b" fontSize={11} tickLine={false} unit="%" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#334155',
                    borderRadius: '6px',
                    fontSize: '12px',
                    color: '#f1f5f9',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '6px' }} />
                <Bar dataKey="xgboost" name="Model A · XGBoost" fill="#10b981" radius={[4, 4, 0, 0]} />
                <Bar dataKey="logreg" name="Model B · LogReg (SMOTE)" fill="#6366f1" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-lg p-5">
          <h3 className="text-sm font-semibold text-slate-100">
            Probability Calibration Curve (Reliability Diagram)
          </h3>
          <p className="text-xs text-slate-400 mt-0.5 mb-4">
            Observed conversion rate vs. predicted decile bin (closer to dashed diagonal = better calibrated)
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={calibrationData}
                margin={{ top: 8, right: 12, left: 0, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="binLabel" stroke="#64748b" fontSize={10} tickLine={false} />
                <YAxis domain={[0, 100]} stroke="#64748b" fontSize={11} tickLine={false} unit="%" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#334155',
                    borderRadius: '6px',
                    fontSize: '12px',
                    color: '#f1f5f9',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '6px' }} />
                <Line
                  type="monotone"
                  dataKey="ideal"
                  name="Perfect Calibration"
                  stroke="#475569"
                  strokeDasharray="5 5"
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="xgbActual"
                  name="Model A · XGBoost"
                  stroke="#10b981"
                  strokeWidth={2.5}
                  dot={{ r: 3 }}
                />
                <Line
                  type="monotone"
                  dataKey="logregActual"
                  name="Model B · LogReg (Platt)"
                  stroke="#6366f1"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Confusion Matrices */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {renderConfusionMatrix(xgbMetrics)}
        {renderConfusionMatrix(logregMetrics)}
      </section>

      {/* Error Analysis & Bias Mitigation */}
      <section className="bg-slate-900 border border-slate-800 rounded-lg p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-100">
            Error Analysis &amp; Bias Mitigation
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Handling the ~18% class imbalance, non-linear model divergence, and incomplete historical CRM records
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs leading-relaxed">
          <div className="bg-slate-950/60 border border-slate-800 rounded-lg p-4 space-y-2">
            <div className="font-semibold text-indigo-300">
              SMOTE Imbalance Handling ({errorStats.posRate.toFixed(1)}% Positives)
            </div>
            <p className="text-slate-300">
              Because only ~18% of B2B leads convert, naive classifiers maximize accuracy by ignoring minority buyers. Model B applies SMOTE-weighted gradient updates during training to boost recall, followed by Platt sigmoid calibration to restore true real-world probability priors (preventing inflated conversion forecasts).
            </p>
          </div>

          <div className="bg-slate-950/60 border border-slate-800 rounded-lg p-4 space-y-2">
            <div className="font-semibold text-amber-300">
              Incomplete Records ({errorStats.sparseTotal.toLocaleString()} Sparse Leads)
            </div>
            <p className="text-slate-300">
              Leads with &lt;50% CRM completeness convert at {errorStats.sparseConvRate.toFixed(1)}%, yet zero-imputation biases models against new inbound prospects. LeadPulse flags these records with an uncertainty warning, widens their 90% confidence interval, and shrinks estimates gently toward their enquiry category prior.
            </p>
          </div>

          <div className="bg-slate-950/60 border border-slate-800 rounded-lg p-4 space-y-2">
            <div className="font-semibold text-emerald-400">
              Model Divergence ({errorStats.disagreements.toLocaleString()} Boundary Cases)
            </div>
            <p className="text-slate-300">
              Model A and Model B diverge by &ge;14 percentage points on {errorStats.disagreements.toLocaleString()} leads—typically where long discovery calls coincide with sudden ghosting or rapid sub-4h responses. XGBoost captures these non-linear interaction thresholds while LogReg provides a transparent linear sanity check.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};
