import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

interface AiFallbackNoticeProps {
  message: string;
  onRetry: () => void;
  retrying?: boolean;
}

export const AiFallbackNotice: React.FC<AiFallbackNoticeProps> = ({
  message,
  onRetry,
  retrying = false,
}) => {
  return (
    <div className="bg-amber-500/10 border border-amber-500/30 rounded-lg p-4 space-y-2.5 text-xs">
      <div className="flex items-start gap-2.5">
        <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
        <div className="space-y-1 flex-1">
          <div className="font-semibold text-amber-200">
            AI Narrative Temporarily Unavailable
          </div>
          <p className="text-slate-300 leading-relaxed">{message}</p>
          <p className="text-slate-400 leading-relaxed">
            Deterministic ML probability scores, confidence intervals, and SHAP feature attributions remain active above.
          </p>
        </div>
      </div>
      <div className="flex justify-end">
        <button
          type="button"
          disabled={retrying}
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-slate-200 border border-slate-700 rounded-md transition-colors"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          {retrying ? 'Retrying...' : 'Retry AI Request'}
        </button>
      </div>
    </div>
  );
};
