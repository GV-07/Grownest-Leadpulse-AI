import React, { useMemo, useState } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Check, CheckCircle2, Copy, ExternalLink, RotateCcw, Send, Sparkles } from 'lucide-react';
import {
  DispatchLogEntry,
  GhostingStrategyResponse,
  ModelType,
  ScoredLead,
} from '../types/leads';
import { simulateGhostingDecay } from '../engine/predictiveModels';
import { fetchGhostingStrategy } from '../services/geminiApi';
import {
  buildGmailComposeUrl,
  DISPATCH_RECIPIENT_EMAIL,
  sendEmailViaAppsScript,
} from '../services/emailDispatch';
import { PriorityBadge, StatusLabel } from './PriorityTag';
import { AiFallbackNotice } from './AiFallbackNotice';
import { AutomatedDispatchLog } from './AutomatedDispatchLog';

interface GhostingSimulatorProps {
  leads: ScoredLead[];
  activeModel: ModelType;
  dispatchLog: DispatchLogEntry[];
  onLogDispatch: (entry: DispatchLogEntry) => void;
}

export const GhostingSimulator: React.FC<GhostingSimulatorProps> = ({
  leads,
  activeModel,
  dispatchLog,
  onLogDispatch,
}) => {
  const hotCandidates = useMemo(() => {
    const strictHot = leads
      .filter((l) => l[activeModel].probability >= 0.80 && l.unanswered_followups <= 1)
      .sort((a, b) => b[activeModel].probability - a[activeModel].probability);
    if (strictHot.length >= 10) return strictHot.slice(0, 60);
    return leads
      .filter((l) => l[activeModel].probability >= 0.70)
      .sort((a, b) => b[activeModel].probability - a[activeModel].probability)
      .slice(0, 60);
  }, [leads, activeModel]);

  const [selectedId, setSelectedId] = useState<string>(() => hotCandidates[0]?.lead_id ?? '');
  const [addedUnanswered, setAddedUnanswered] = useState<number>(3);
  const [addedInactiveDays, setAddedInactiveDays] = useState<number>(14);
  const [strategy, setStrategy] = useState<GhostingStrategyResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [dispatchResult, setDispatchResult] = useState<{
    status: 'Sent' | 'Failed';
    message: string;
    time: string;
  } | null>(null);

  const selectedLead = useMemo(
    () =>
      hotCandidates.find((l) => l.lead_id === selectedId) ?? hotCandidates[0] ?? null,
    [hotCandidates, selectedId]
  );

  const simulation = useMemo(() => {
    if (!selectedLead) return null;
    return simulateGhostingDecay(
      selectedLead,
      addedUnanswered,
      addedInactiveDays,
      activeModel
    );
  }, [selectedLead, addedUnanswered, addedInactiveDays, activeModel]);

  const handleSelectLead = (id: string) => {
    setSelectedId(id);
    setStrategy(null);
    setError(null);
    setDispatchResult(null);
  };

  const handleGenerateStrategy = async () => {
    if (!selectedLead || !simulation) return;
    setLoading(true);
    setError(null);
    setDispatchResult(null);
    try {
      const res = await fetchGhostingStrategy({
        lead: selectedLead,
        baselineProbability: simulation.baselineOutput.probability,
        simulatedProbability: simulation.simulatedOutput.probability,
        baselineStatus: simulation.baselineOutput.engagementStatus,
        simulatedStatus: simulation.simulatedOutput.engagementStatus,
        addedUnanswered,
        addedInactiveDays,
        simulatedVelocity: simulation.simulatedVelocity,
      });
      setStrategy(res);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to generate recovery strategy.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = () => {
    if (!strategy) return;
    navigator.clipboard.writeText(strategy.non_pushy_message);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleSendAutomatedEmail = () => {
    if (!selectedLead || !strategy) return;
    const subject = `Recovery Outreach: ${selectedLead.name} (${selectedLead.company}) — ${selectedLead.enquiry_category}`;
    const timestamp = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

    sendEmailViaAppsScript(subject, strategy.non_pushy_message);
    const deliveredMsg = `Delivered to ${DISPATCH_RECIPIENT_EMAIL}`;

    setDispatchResult({
      status: 'Sent',
      message: deliveredMsg,
      time: timestamp,
    });

    onLogDispatch({
      id: `DSP-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp,
      source: 'Ghosting Simulator',
      leadId: selectedLead.lead_id,
      leadName: selectedLead.name,
      company: selectedLead.company,
      enquiryCategory: selectedLead.enquiry_category,
      recipientEmail: DISPATCH_RECIPIENT_EMAIL,
      channel: strategy.recovery_channel,
      subject,
      message: strategy.non_pushy_message,
      status: 'Sent',
      providerMessage: deliveredMsg,
    });
  };

  if (!selectedLead || !simulation) {
    return (
      <div className="bg-slate-900 border border-slate-800 rounded-lg p-8 text-center text-sm text-slate-400">
        No high-probability leads available in this cohort. Try regenerating the dataset.
      </div>
    );
  }

  const probDrop =
    (simulation.simulatedOutput.probability - simulation.baselineOutput.probability) *
    100;
  const velDrop = simulation.simulatedVelocity - simulation.baselineVelocity;

  return (
    <div className="space-y-6">
      {/* Control Panel & Lead Selector */}
      <section className="bg-slate-900 border border-slate-800 rounded-lg p-5 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              High-Intent Lead Ghosting &amp; Velocity Decay Simulator
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Select an Active Hot lead (&gt;80% initial conversion probability) and simulate consecutive unanswered touches
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setAddedUnanswered(0);
                setAddedInactiveDays(0);
                setStrategy(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-md transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset to Baseline
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Select Hot Lead */}
          <div className="lg:col-span-4 space-y-2">
            <label
              htmlFor="ghosting-lead-select"
              className="block text-xs font-medium text-slate-300"
            >
              Target High-Priority Lead ({hotCandidates.length} Hot candidates)
            </label>
            <select
              id="ghosting-lead-select"
              value={selectedLead.lead_id}
              onChange={(e) => handleSelectLead(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-md px-3 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-indigo-500"
            >
              {hotCandidates.map((lead) => (
                <option key={lead.lead_id} value={lead.lead_id}>
                  {lead.lead_id} · {lead.name} ({lead.company}) —{' '}
                  {(lead[activeModel].probability * 100).toFixed(1)}%
                </option>
              ))}
            </select>
            <div className="text-xs text-slate-400 pt-1">
              {selectedLead.enquiry_category} · Avg call{' '}
              <span className="font-mono text-slate-200">
                {selectedLead.avg_call_duration_mins.toFixed(1)}m
              </span>{' '}
              · Response{' '}
              <span className="font-mono text-slate-200">
                {selectedLead.avg_response_time_hrs.toFixed(1)}h
              </span>
            </div>
          </div>

          {/* Slider: Added Unanswered Follow-ups */}
          <div className="lg:col-span-4 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="slider-unanswered" className="font-medium text-slate-300">
                Consecutive Unanswered Follow-ups
              </label>
              <span className="font-mono font-semibold text-amber-400 tabular-nums">
                +{addedUnanswered} ({simulation.simulatedUnanswered} total)
              </span>
            </div>
            <input
              id="slider-unanswered"
              type="range"
              min={0}
              max={5}
              step={1}
              value={addedUnanswered}
              onChange={(e) => {
                setAddedUnanswered(Number(e.target.value));
                setStrategy(null);
              }}
              className="w-full accent-indigo-500 cursor-pointer"
            />
            <div className="flex justify-between text-[11px] font-mono text-slate-500">
              <span>0 (Active)</span>
              <span>1</span>
              <span>2</span>
              <span>3</span>
              <span>4</span>
              <span>5 (Ghosting)</span>
            </div>
          </div>

          {/* Slider: Added Days of Inactivity */}
          <div className="lg:col-span-4 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="slider-inactive" className="font-medium text-slate-300">
                Added Days of Inactivity
              </label>
              <span className="font-mono font-semibold text-amber-400 tabular-nums">
                +{addedInactiveDays}d ({simulation.simulatedInactiveDays}d total)
              </span>
            </div>
            <input
              id="slider-inactive"
              type="range"
              min={0}
              max={30}
              step={1}
              value={addedInactiveDays}
              onChange={(e) => {
                setAddedInactiveDays(Number(e.target.value));
                setStrategy(null);
              }}
              className="w-full accent-indigo-500 cursor-pointer"
            />
            <div className="flex justify-between text-[11px] font-mono text-slate-500">
              <span>0d</span>
              <span>7d</span>
              <span>14d</span>
              <span>21d</span>
              <span>30d</span>
            </div>
          </div>
        </div>
      </section>

      {/* Before / After Impact & Decay Chart */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Status & Metric Comparison */}
        <div className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-lg p-5 space-y-4">
          <h3 className="text-sm font-semibold text-slate-100">
            Real-Time Re-Scoring Impact
          </h3>

          <div className="grid grid-cols-2 gap-3">
            <div className="bg-slate-950/60 border border-slate-800 rounded-md p-3.5">
              <div className="text-[11px] text-slate-400">Baseline State</div>
              <div className="mt-1.5 text-2xl font-mono font-semibold tabular-nums text-emerald-400">
                {(simulation.baselineOutput.probability * 100).toFixed(1)}%
              </div>
              <div className="mt-2 flex items-center justify-between gap-2">
                <StatusLabel status={simulation.baselineOutput.engagementStatus} />
                <PriorityBadge tier={simulation.baselineOutput.priorityTier} />
              </div>
            </div>

            <div className="bg-slate-950/60 border border-slate-800 rounded-md p-3.5">
              <div className="text-[11px] text-slate-400">Post-Ghosting State</div>
              <div className="mt-1.5 text-2xl font-mono font-semibold tabular-nums text-amber-400">
                {(simulation.simulatedOutput.probability * 100).toFixed(1)}%
              </div>
              <div className="mt-2 flex items-center justify-between gap-2">
                <StatusLabel status={simulation.simulatedOutput.engagementStatus} />
                <PriorityBadge tier={simulation.simulatedOutput.priorityTier} />
              </div>
            </div>
          </div>

          <div className="divide-y divide-slate-800 text-xs">
            <div className="py-2.5 flex items-center justify-between">
              <span className="text-slate-400">Conversion Probability Delta</span>
              <span
                className={`font-mono font-semibold tabular-nums ${
                  probDrop < 0 ? 'text-rose-400' : 'text-slate-200'
                }`}
              >
                {probDrop > 0 ? '+' : ''}
                {probDrop.toFixed(1)} percentage pts
              </span>
            </div>
            <div className="py-2.5 flex items-center justify-between">
              <span className="text-slate-400">Engagement Velocity Decay</span>
              <span className="font-mono font-semibold tabular-nums text-amber-300">
                {simulation.baselineVelocity.toFixed(1)} &rarr;{' '}
                {simulation.simulatedVelocity.toFixed(1)} ({velDrop.toFixed(1)})
              </span>
            </div>
            <div className="py-2.5 flex items-center justify-between">
              <span className="text-slate-400">Status Transition</span>
              <span className="text-slate-200 font-medium">
                {simulation.baselineOutput.engagementStatus} &rarr;{' '}
                {simulation.simulatedOutput.engagementStatus}
              </span>
            </div>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={handleGenerateStrategy}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-md transition-colors"
          >
            <Sparkles className="w-4 h-4" />
            {loading
              ? 'Generating Recovery Playbook...'
              : 'Generate Non-Pushy Recovery Strategy'}
          </button>
        </div>

        {/* Trajectory Chart */}
        <div className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-lg p-5 flex flex-col">
          <div className="flex items-start justify-between gap-4 mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-100">
                Probability &amp; Velocity Decay Trajectory
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Non-linear XGBoost cliff vs. smooth Logistic Regression decay over unanswered follow-ups
              </p>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={simulation.trajectory}
                margin={{ top: 8, right: 16, left: 0, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis
                  dataKey="step"
                  stroke="#64748b"
                  fontSize={11}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  stroke="#64748b"
                  fontSize={11}
                  tickLine={false}
                  unit="%"
                />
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
                  dataKey="xgboostProb"
                  name="Model A · XGBoost Prob (%)"
                  stroke="#10b981"
                  strokeWidth={2.5}
                  dot={{ r: 3.5 }}
                />
                <Line
                  type="monotone"
                  dataKey="logregProb"
                  name="Model B · LogReg Prob (%)"
                  stroke="#6366f1"
                  strokeWidth={2}
                  strokeDasharray="4 4"
                  dot={{ r: 3 }}
                />
                <Line
                  type="monotone"
                  dataKey="velocity"
                  name="Activity Velocity Index"
                  stroke="#f59e0b"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Gemini Recovery Playbook Output */}
      {error && (
        <AiFallbackNotice
          message={error}
          onRetry={handleGenerateStrategy}
          retrying={loading}
        />
      )}

      {loading && (
        <div className="bg-slate-900 border border-slate-800 rounded-lg p-6 space-y-3">
          <div className="h-4 bg-slate-800 rounded w-1/3" />
          <div className="h-3 bg-slate-800 rounded w-full" />
          <div className="h-3 bg-slate-800 rounded w-5/6" />
          <div className="h-16 bg-slate-800/70 rounded w-full mt-2" />
        </div>
      )}

      {strategy && !loading && (
        <section className="bg-slate-900 border border-slate-800 rounded-lg p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
            <div>
              <h3 className="text-base font-semibold text-slate-100">
                Tailored Non-Pushy Recovery Strategy
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                {selectedLead.name} · {selectedLead.company} · {selectedLead.enquiry_category}
              </p>
            </div>
            <div className="text-xs font-mono text-indigo-300">
              Channel: {strategy.recovery_channel} · {strategy.recommended_wait_window}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs leading-relaxed">
            <div className="space-y-4">
              <div>
                <div className="font-semibold text-slate-200 mb-1">
                  Momentum Diagnosis
                </div>
                <p className="text-slate-300">{strategy.diagnosis}</p>
              </div>
              <div>
                <div className="font-semibold text-emerald-400 mb-1">
                  Value-First Anchor
                </div>
                <p className="text-slate-300">{strategy.value_anchor}</p>
              </div>
              <div>
                <div className="font-semibold text-amber-300 mb-1">
                  Escalation &amp; Cadence Guardrail
                </div>
                <p className="text-slate-300">{strategy.escalation_guardrail}</p>
              </div>
            </div>

            <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-4 flex flex-col justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5 border-b border-slate-800 pb-2.5">
                  <span className="font-semibold text-slate-200">
                    Ready-to-Send Non-Pushy Message
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {dispatchResult?.status === 'Sent' && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 rounded whitespace-nowrap">
                        <CheckCircle2 className="w-3 h-3" />
                        {dispatchResult.message} ({dispatchResult.time})
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={handleCopy}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded transition-colors"
                    >
                      {copied ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-400" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          Copy Copy
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={handleSendAutomatedEmail}
                      className="inline-flex items-center gap-1.5 px-3 py-1 text-[11px] font-medium bg-emerald-600 hover:bg-emerald-500 text-white rounded transition-colors"
                    >
                      <Send className="w-3 h-3" />
                      Auto-Send Email
                    </button>
                    <a
                      href={buildGmailComposeUrl(
                        `Recovery Outreach: ${selectedLead.name} (${selectedLead.company}) — ${selectedLead.enquiry_category}`,
                        strategy.non_pushy_message
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1 text-[11px] font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 rounded transition-colors"
                    >
                      <ExternalLink className="w-3 h-3 text-indigo-400" />
                      Open in Gmail
                    </a>
                  </div>
                </div>
                {dispatchResult?.status === 'Failed' && (
                  <div className="mb-2.5 bg-rose-500/10 border border-rose-500/30 rounded px-3 py-2 text-[11px] text-rose-300">
                    {dispatchResult.message}
                  </div>
                )}
                <p className="text-slate-200 whitespace-pre-line leading-relaxed">
                  {strategy.non_pushy_message}
                </p>
              </div>
            </div>
          </div>
        </section>
      )}

      <AutomatedDispatchLog entries={dispatchLog} />
    </div>
  );
};
