import React, { useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronUp, Mail, XCircle } from 'lucide-react';
import { DispatchLogEntry } from '../types/leads';
import { DISPATCH_RECIPIENT_EMAIL } from '../services/emailDispatch';

interface AutomatedDispatchLogProps {
  entries: DispatchLogEntry[];
}

export const AutomatedDispatchLog: React.FC<AutomatedDispatchLogProps> = ({
  entries,
}) => {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const sentCount = entries.filter((e) => e.status === 'Sent').length;

  return (
    <section className="bg-slate-900 border border-slate-800 rounded-lg overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <Mail className="w-4 h-4 text-indigo-400 shrink-0" />
          <div>
            <h3 className="text-sm font-semibold text-slate-100">
              Automated Dispatch Log
            </h3>
            <p className="text-xs text-slate-400">
              Google Apps Script Web App real-time delivery log · Target recipient:{' '}
              <span className="font-mono text-slate-200">
                {DISPATCH_RECIPIENT_EMAIL}
              </span>
            </p>
          </div>
        </div>
        <div className="text-xs font-mono tabular-nums text-slate-400">
          <span className="text-emerald-400 font-semibold">{sentCount}</span> sent ·{' '}
          {entries.length} total
        </div>
      </div>

      {entries.length === 0 ? (
        <div className="p-8 text-center text-xs text-slate-400">
          No automated emails dispatched yet. Generate an outreach message above and click Auto-Send Email to log delivery for{' '}
          <span className="font-mono text-slate-300">{DISPATCH_RECIPIENT_EMAIL}</span>.
        </div>
      ) : (
        <div className="divide-y divide-slate-800/70">
          {entries.map((entry) => {
            const isExpanded = expandedId === entry.id;
            const isSent = entry.status === 'Sent';
            return (
              <div key={entry.id} className="px-5 py-3.5 text-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border font-medium ${
                          isSent
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                            : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                        }`}
                      >
                        {isSent ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : (
                          <XCircle className="w-3 h-3" />
                        )}
                        {entry.status}
                      </span>
                      <span className="font-semibold text-slate-100 truncate">
                        {entry.subject}
                      </span>
                    </div>
                    <div className="text-slate-400 flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-indigo-300">{entry.leadId}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {entry.leadName} ({entry.company})
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{entry.source}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{entry.timestamp}</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setExpandedId(isExpanded ? null : entry.id)
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-800 rounded transition-colors self-start sm:self-center shrink-0"
                  >
                    {isExpanded ? (
                      <>
                        Hide Body
                        <ChevronUp className="w-3 h-3" />
                      </>
                    ) : (
                      <>
                        View Message
                        <ChevronDown className="w-3 h-3" />
                      </>
                    )}
                  </button>
                </div>

                {isExpanded && (
                  <div className="mt-3 bg-slate-950/70 border border-slate-800 rounded-md p-3 space-y-2">
                    <div className="text-[11px] text-slate-400 flex flex-wrap items-center justify-between gap-2">
                      <span>
                        To: <span className="font-mono text-slate-200">{entry.recipientEmail}</span>
                      </span>
                      {entry.providerMessage && (
                        <span className="text-slate-400">{entry.providerMessage}</span>
                      )}
                    </div>
                    <p className="text-slate-200 whitespace-pre-line leading-relaxed">
                      {entry.message}
                    </p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
