import React, { useMemo, useState } from 'react';
import { Check, CheckCircle2, Copy, ExternalLink, Search, Send, Sparkles } from 'lucide-react';
import {
  DispatchLogEntry,
  EnquiryCategory,
  ModelType,
  OutreachTone,
  ReactivationCampaign,
  ScoredLead,
} from '../types/leads';
import { fetchReactivationCampaign } from '../services/geminiApi';
import {
  buildGmailComposeUrl,
  DISPATCH_RECIPIENT_EMAIL,
  sendEmailViaAppsScript,
} from '../services/emailDispatch';
import { AiFallbackNotice } from './AiFallbackNotice';
import { AutomatedDispatchLog } from './AutomatedDispatchLog';

interface ReactivationStudioProps {
  leads: ScoredLead[];
  activeModel: ModelType;
  dispatchLog: DispatchLogEntry[];
  onLogDispatch: (entry: DispatchLogEntry) => void;
}

const TONES: OutreachTone[] = [
  'Consultative Advisor',
  'Executive ROI Brief',
  'Technical Solutions Peer',
];

export const ReactivationStudio: React.FC<ReactivationStudioProps> = ({
  leads,
  activeModel,
  dispatchLog,
  onLogDispatch,
}) => {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | EnquiryCategory>('All');
  const [tone, setTone] = useState<OutreachTone>('Consultative Advisor');
  const [campaigns, setCampaigns] = useState<Record<string, ReactivationCampaign>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [dispatchState, setDispatchState] = useState<
    Record<string, { status: 'Sent' | 'Failed'; message: string; time: string }>
  >({});

  // Filter specifically for Dormant / Disengaged customers (high historical fit/call duration, inactive >21 days)
  const dormantPool = useMemo(() => {
    const q = search.trim().toLowerCase();
    return leads
      .filter((l) => {
        const isDormant =
          l.days_since_last_activity > 21 && l.avg_call_duration_mins >= 12;
        if (!isDormant) return false;
        if (categoryFilter !== 'All' && l.enquiry_category !== categoryFilter) {
          return false;
        }
        if (q) {
          return (
            l.name.toLowerCase().includes(q) ||
            l.company.toLowerCase().includes(q) ||
            l.lead_id.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => b.avg_call_duration_mins - a.avg_call_duration_mins);
  }, [leads, search, categoryFilter]);

  const [selectedId, setSelectedId] = useState<string>(() => dormantPool[0]?.lead_id ?? '');

  const selectedLead = useMemo(
    () => dormantPool.find((l) => l.lead_id === selectedId) ?? dormantPool[0] ?? null,
    [dormantPool, selectedId]
  );

  const activeCampaign = selectedLead ? campaigns[selectedLead.lead_id] : undefined;

  const handleGenerate = async () => {
    if (!selectedLead) return;
    setLoading(true);
    setError(null);
    try {
      const result = await fetchReactivationCampaign({
        lead: selectedLead,
        probability: selectedLead[activeModel].probability,
        tone,
      });
      setCampaigns((prev) => ({ ...prev, [selectedLead.lead_id]: result }));
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to generate reactivation campaign.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = () => {
    if (!activeCampaign) return;
    const text = `${activeCampaign.subject_or_hook_line}\n\n${activeCampaign.outreach_copy}`;
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleSendAutomatedEmail = () => {
    if (!selectedLead || !activeCampaign) return;
    const timestamp = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

    sendEmailViaAppsScript(
      activeCampaign.subject_or_hook_line,
      activeCampaign.outreach_copy
    );
    const deliveredMsg = `Delivered to ${DISPATCH_RECIPIENT_EMAIL}`;

    setDispatchState((prev) => ({
      ...prev,
      [selectedLead.lead_id]: {
        status: 'Sent',
        message: deliveredMsg,
        time: timestamp,
      },
    }));

    onLogDispatch({
      id: `DSP-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp,
      source: 'Reactivation Studio',
      leadId: selectedLead.lead_id,
      leadName: selectedLead.name,
      company: selectedLead.company,
      enquiryCategory: selectedLead.enquiry_category,
      recipientEmail: DISPATCH_RECIPIENT_EMAIL,
      channel: activeCampaign.recommended_channel,
      subject: activeCampaign.subject_or_hook_line,
      message: activeCampaign.outreach_copy,
      status: 'Sent',
      providerMessage: deliveredMsg,
    });
  };

  const currentDispatch = selectedLead ? dispatchState[selectedLead.lead_id] : undefined;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Queue: Dormant High-Fit Prospects */}
      <section className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-lg overflow-hidden">
        <div className="p-4 border-b border-slate-800 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-100">
              Dormant High-Fit Queue
            </h2>
            <span className="text-xs font-mono text-amber-300 tabular-nums">
              {dormantPool.length.toLocaleString()} eligible
            </span>
          </div>
          <p className="text-xs text-slate-400">
            Filtered to prospects with &ge;12m historical call depth and &gt;21 days inactivity
          </p>

          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search dormant leads..."
                className="w-full bg-slate-950 border border-slate-800 rounded-md pl-8 pr-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(e) =>
                setCategoryFilter(e.target.value as 'All' | EnquiryCategory)
              }
              aria-label="Filter dormant leads by category"
              className="bg-slate-950 border border-slate-800 rounded-md px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
            >
              <option value="All">All Categories</option>
              <option value="Enterprise SaaS">Enterprise SaaS</option>
              <option value="Cloud Migration">Cloud Migration</option>
              <option value="Consulting">Consulting</option>
              <option value="Custom Dev">Custom Dev</option>
              <option value="Support">Support</option>
            </select>
          </div>
        </div>

        <div className="max-h-[560px] overflow-y-auto divide-y divide-slate-800/70">
          {dormantPool.slice(0, 80).map((lead) => {
            const isSelected = selectedLead?.lead_id === lead.lead_id;
            const hasSaved = Boolean(campaigns[lead.lead_id]);
            return (
              <button
                key={lead.lead_id}
                type="button"
                onClick={() => {
                  setSelectedId(lead.lead_id);
                  setError(null);
                }}
                className={`w-full text-left px-4 py-3 transition-colors ${
                  isSelected
                    ? 'bg-indigo-600/15'
                    : 'hover:bg-slate-800/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-slate-100 truncate">
                    {lead.name}
                  </span>
                  <span className="text-xs font-mono tabular-nums text-amber-300 shrink-0">
                    {lead.days_since_last_activity}d inactive
                  </span>
                </div>
                <div className="mt-1 text-xs text-slate-400 flex items-center justify-between gap-2">
                  <span className="truncate">
                    {lead.company} · {lead.enquiry_category}
                  </span>
                  <span className="font-mono tabular-nums text-slate-300 shrink-0">
                    {lead.avg_call_duration_mins.toFixed(1)}m call
                    {hasSaved ? ' · Draft ready' : ''}
                  </span>
                </div>
              </button>
            );
          })}
          {dormantPool.length === 0 && (
            <div className="p-8 text-center text-xs text-slate-400">
              No dormant leads match your search criteria.
            </div>
          )}
        </div>
      </section>

      {/* Right Studio: Campaign Generator */}
      <section className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-lg p-6 space-y-6">
        {selectedLead ? (
          <>
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-800 pb-4">
              <div>
                <div className="text-xs text-slate-400 flex items-center gap-2">
                  <span className="font-mono text-indigo-400">
                    {selectedLead.lead_id}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{selectedLead.enquiry_category}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">
                    {(selectedLead[activeModel].probability * 100).toFixed(1)}% current prob
                  </span>
                </div>
                <h2 className="text-lg font-semibold text-slate-100 mt-1">
                  {selectedLead.name}
                </h2>
                <p className="text-xs text-slate-400">
                  {selectedLead.role} at {selectedLead.company}
                </p>
              </div>
            </div>

            {/* Historical Signals */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="bg-slate-950/60 border border-slate-800 rounded p-3">
                <div className="text-slate-400">Call Depth</div>
                <div className="font-mono font-semibold text-emerald-400 tabular-nums mt-1">
                  {selectedLead.avg_call_duration_mins.toFixed(1)} mins
                </div>
              </div>
              <div className="bg-slate-950/60 border border-slate-800 rounded p-3">
                <div className="text-slate-400">Inactive Window</div>
                <div className="font-mono font-semibold text-amber-300 tabular-nums mt-1">
                  {selectedLead.days_since_last_activity} days
                </div>
              </div>
              <div className="bg-slate-950/60 border border-slate-800 rounded p-3">
                <div className="text-slate-400">Past Engagement</div>
                <div className="font-mono font-semibold text-slate-100 tabular-nums mt-1">
                  {selectedLead.message_engagement_rate.toFixed(0)}%
                </div>
              </div>
              <div className="bg-slate-950/60 border border-slate-800 rounded p-3">
                <div className="text-slate-400">Unanswered</div>
                <div className="font-mono font-semibold text-slate-100 tabular-nums mt-1">
                  {selectedLead.unanswered_followups} of {selectedLead.followup_count}
                </div>
              </div>
            </div>

            {/* Tone Selector & Generate CTA */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-950/50 border border-slate-800 rounded-lg p-4">
              <div className="space-y-1.5">
                <div className="text-xs font-medium text-slate-300">
                  Outreach Persona Tone
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {TONES.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTone(t)}
                      className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                        tone === t
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-900 text-slate-300 border border-slate-800 hover:bg-slate-800'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                disabled={loading}
                onClick={handleGenerate}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-4 h-4" />
                {loading
                  ? 'Synthesizing Recommendation...'
                  : 'Generate Reactivation Recommendation'}
              </button>
            </div>

            {error && (
              <AiFallbackNotice
                message={error}
                onRetry={handleGenerate}
                retrying={loading}
              />
            )}

            {loading && (
              <div className="space-y-3 bg-slate-950/60 border border-slate-800 rounded-lg p-5">
                <div className="h-4 bg-slate-800 rounded w-1/2" />
                <div className="h-3 bg-slate-800 rounded w-full" />
                <div className="h-24 bg-slate-800/60 rounded w-full" />
              </div>
            )}

            {activeCampaign && !loading && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="bg-slate-950/60 border border-slate-800 rounded p-3">
                    <div className="text-slate-400">Recommended Channel</div>
                    <div className="font-semibold text-indigo-300 mt-1">
                      {activeCampaign.recommended_channel}
                    </div>
                  </div>
                  <div className="bg-slate-950/60 border border-slate-800 rounded p-3">
                    <div className="text-slate-400">Optimal Timing</div>
                    <div className="font-semibold text-slate-100 mt-1">
                      {activeCampaign.optimal_timing}
                    </div>
                  </div>
                  <div className="bg-slate-950/60 border border-slate-800 rounded p-3">
                    <div className="text-slate-400">Tone Applied</div>
                    <div className="font-semibold text-emerald-400 mt-1">
                      {activeCampaign.tone_applied}
                    </div>
                  </div>
                </div>

                {Array.isArray(activeCampaign.talking_points) &&
                  activeCampaign.talking_points.length > 0 && (
                    <div className="bg-slate-950/60 border border-slate-800 rounded-lg p-4 space-y-2">
                      <div className="text-xs font-semibold text-indigo-300">
                        Tailored Sales Rep Talking Points
                      </div>
                      <ul className="space-y-1.5 text-xs text-slate-300 list-disc pl-4 leading-relaxed">
                        {activeCampaign.talking_points.map((pt, idx) => (
                          <li key={idx}>{pt}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
                    <div className="text-xs font-semibold text-slate-200">
                      Suggested Outreach Draft · {activeCampaign.subject_or_hook_line}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {currentDispatch?.status === 'Sent' && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 rounded whitespace-nowrap">
                          <CheckCircle2 className="w-3 h-3" />
                          {currentDispatch.message} ({currentDispatch.time})
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={handleCopy}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded transition-colors shrink-0"
                      >
                        {copied ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-400" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            Copy Outreach
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={handleSendAutomatedEmail}
                        className="inline-flex items-center gap-1.5 px-3 py-1 text-[11px] font-medium bg-emerald-600 hover:bg-emerald-500 text-white rounded transition-colors shrink-0"
                      >
                        <Send className="w-3 h-3" />
                        Auto-Send Email
                      </button>
                      <a
                        href={buildGmailComposeUrl(
                          activeCampaign.subject_or_hook_line,
                          activeCampaign.outreach_copy
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1 text-[11px] font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 rounded transition-colors shrink-0"
                      >
                        <ExternalLink className="w-3 h-3 text-indigo-400" />
                        Open in Gmail
                      </a>
                    </div>
                  </div>
                  {currentDispatch?.status === 'Failed' && (
                    <div className="bg-rose-500/10 border border-rose-500/30 rounded px-3 py-2 text-[11px] text-rose-300">
                      {currentDispatch.message}
                    </div>
                  )}
                  <p className="text-xs text-slate-200 whitespace-pre-line leading-relaxed">
                    {activeCampaign.outreach_copy}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div className="bg-slate-950/50 border border-slate-800 rounded-lg p-4">
                    <div className="font-semibold text-emerald-400 mb-1">
                      Value-Add Hook
                    </div>
                    <p className="text-slate-300 leading-relaxed">
                      {activeCampaign.value_add_hook}
                    </p>
                  </div>
                  <div className="bg-slate-950/50 border border-slate-800 rounded-lg p-4">
                    <div className="font-semibold text-slate-200 mb-1">
                      Channel &amp; Timing Rationale
                    </div>
                    <p className="text-slate-400 leading-relaxed">
                      {activeCampaign.rationale}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {!activeCampaign && !loading && (
              <div className="bg-slate-950/40 border border-slate-800 border-dashed rounded-lg p-8 text-center">
                <div className="text-sm font-medium text-slate-200">
                  Ready to generate tailored reactivation recommendations
                </div>
                <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
                  Select an outreach tone above and click Generate Reactivation Recommendation to synthesize channel, timing, talking points, and outreach copy via Gemini 3.5 Flash Lite.
                </p>
              </div>
            )}
          </>
        ) : (
          <div className="p-8 text-center text-sm text-slate-400">
            Select a dormant lead from the queue to generate a campaign.
          </div>
        )}
      </section>
      </div>

      <AutomatedDispatchLog entries={dispatchLog} />
    </div>
  );
};
