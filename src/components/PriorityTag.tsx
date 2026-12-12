import React from 'react';
import { EngagementStatus, PriorityTier } from '../types/leads';

export function PriorityBadge({ tier }: { tier: PriorityTier }) {
  const styles: Record<PriorityTier, string> = {
    Critical: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    High: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    Medium: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
    Dormant: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  };

  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 text-xs font-medium rounded border whitespace-nowrap shrink-0 ${styles[tier]}`}
    >
      {tier}
    </span>
  );
}

export function StatusLabel({ status }: { status: EngagementStatus }) {
  const styles: Record<EngagementStatus, string> = {
    'Active Hot': 'text-emerald-400',
    'Active Warm': 'text-indigo-300',
    'At-Risk / Stalled': 'text-amber-400',
    'Dormant / Disengaged': 'text-amber-300',
    Cold: 'text-slate-400',
  };

  return (
    <span className={`text-xs font-medium whitespace-nowrap ${styles[status]}`}>
      {status}
    </span>
  );
}
