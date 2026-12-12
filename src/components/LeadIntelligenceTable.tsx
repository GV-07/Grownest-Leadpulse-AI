import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Search,
} from 'lucide-react';
import {
  EnquiryCategory,
  ModelType,
  PriorityTier,
  ScoredLead,
} from '../types/leads';
import { PriorityBadge, StatusLabel } from './PriorityTag';

interface LeadIntelligenceTableProps {
  leads: ScoredLead[];
  activeModel: ModelType;
  initialStatusFilter?: string;
  onSelectLead: (lead: ScoredLead) => void;
}

type SortKey =
  | 'probability'
  | 'activity_velocity_score'
  | 'data_completeness_score'
  | 'days_since_last_activity'
  | 'modelAgreement';

export const LeadIntelligenceTable: React.FC<LeadIntelligenceTableProps> = ({
  leads,
  activeModel,
  initialStatusFilter = 'All',
  onSelectLead,
}) => {
  const [search, setSearch] = useState('');
  const [tierFilter, setTierFilter] = useState<'All' | PriorityTier>('All');
  const [statusFilter, setStatusFilter] = useState<string>(initialStatusFilter);
  const [categoryFilter, setCategoryFilter] = useState<'All' | EnquiryCategory>('All');
  const [completenessFilter, setCompletenessFilter] = useState<'All' | 'Sparse' | 'Complete'>('All');
  const [sortKey, setSortKey] = useState<SortKey>('probability');
  const [sortAsc, setSortAsc] = useState(false);
  const [page, setPage] = useState(1);
  const pageSize = 25;

  const filteredLeads = useMemo(() => {
    const q = search.trim().toLowerCase();
    const result = leads.filter((lead) => {
      const out = lead[activeModel];
      if (q) {
        const hit =
          lead.lead_id.toLowerCase().includes(q) ||
          lead.name.toLowerCase().includes(q) ||
          lead.company.toLowerCase().includes(q);
        if (!hit) return false;
      }
      if (tierFilter !== 'All' && out.priorityTier !== tierFilter) return false;
      if (statusFilter !== 'All' && out.engagementStatus !== statusFilter) return false;
      if (categoryFilter !== 'All' && lead.enquiry_category !== categoryFilter) return false;
      if (completenessFilter === 'Sparse' && lead.data_completeness_score >= 50) return false;
      if (completenessFilter === 'Complete' && lead.data_completeness_score < 50) return false;
      return true;
    });

    result.sort((a, b) => {
      let va = 0;
      let vb = 0;
      if (sortKey === 'probability') {
        va = a[activeModel].probability;
        vb = b[activeModel].probability;
      } else if (sortKey === 'modelAgreement') {
        va = a.modelAgreement;
        vb = b.modelAgreement;
      } else {
        va = a[sortKey];
        vb = b[sortKey];
      }
      return sortAsc ? va - vb : vb - va;
    });

    return result;
  }, [
    leads,
    activeModel,
    search,
    tierFilter,
    statusFilter,
    categoryFilter,
    completenessFilter,
    sortKey,
    sortAsc,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredLeads.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageItems = filteredLeads.slice((safePage - 1) * pageSize, safePage * pageSize);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc(!sortAsc);
    } else {
      setSortKey(key);
      setSortAsc(false);
    }
    setPage(1);
  };

  const resetFilters = () => {
    setSearch('');
    setTierFilter('All');
    setStatusFilter('All');
    setCategoryFilter('All');
    setCompletenessFilter('All');
    setPage(1);
  };

  return (
    <div className="space-y-4">
      {/* Filter Toolbar */}
      <div className="bg-slate-900 border border-slate-800 rounded-lg p-4 flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by Lead ID, contact name, or company..."
            className="w-full bg-slate-950 border border-slate-800 rounded-md pl-9 pr-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={tierFilter}
            onChange={(e) => {
              setTierFilter(e.target.value as 'All' | PriorityTier);
              setPage(1);
            }}
            aria-label="Filter by priority tier"
            className="bg-slate-950 border border-slate-800 rounded-md px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
          >
            <option value="All">All Priority Tiers</option>
            <option value="Critical">Critical</option>
            <option value="High">High</option>
            <option value="Medium">Medium</option>
            <option value="Dormant">Dormant</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by engagement status"
            className="bg-slate-950 border border-slate-800 rounded-md px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
          >
            <option value="All">All Statuses</option>
            <option value="Active Hot">Active Hot</option>
            <option value="Active Warm">Active Warm</option>
            <option value="At-Risk / Stalled">At-Risk / Stalled</option>
            <option value="Dormant / Disengaged">Dormant / Disengaged</option>
            <option value="Cold">Cold</option>
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value as 'All' | EnquiryCategory);
              setPage(1);
            }}
            aria-label="Filter by enquiry category"
            className="bg-slate-950 border border-slate-800 rounded-md px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
          >
            <option value="All">All Categories</option>
            <option value="Enterprise SaaS">Enterprise SaaS</option>
            <option value="Cloud Migration">Cloud Migration</option>
            <option value="Consulting">Consulting</option>
            <option value="Custom Dev">Custom Dev</option>
            <option value="Support">Support</option>
          </select>

          <select
            value={completenessFilter}
            onChange={(e) => {
              setCompletenessFilter(e.target.value as 'All' | 'Sparse' | 'Complete');
              setPage(1);
            }}
            aria-label="Filter by data completeness"
            className="bg-slate-950 border border-slate-800 rounded-md px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
          >
            <option value="All">All Completeness</option>
            <option value="Sparse">Sparse History (&lt;50%)</option>
            <option value="Complete">Complete (&ge;50%)</option>
          </select>

          {(search ||
            tierFilter !== 'All' ||
            statusFilter !== 'All' ||
            categoryFilter !== 'All' ||
            completenessFilter !== 'All') && (
            <button
              type="button"
              onClick={resetFilters}
              className="px-3 py-2 text-xs font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              Reset Filters
            </button>
          )}
        </div>
      </div>

      {/* Data Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between text-xs text-slate-400">
          <span className="tabular-nums">
            Showing {filteredLeads.length === 0 ? 0 : (safePage - 1) * pageSize + 1}–
            {Math.min(safePage * pageSize, filteredLeads.length)} of{' '}
            {filteredLeads.length.toLocaleString()} matching leads
          </span>
          <span>Click any row to open SHAP feature attributions &amp; Gemini explanation</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 bg-slate-950/50 text-xs font-medium text-slate-400">
                <th className="py-2.5 px-4">Lead</th>
                <th className="py-2.5 px-3">Enquiry Category</th>
                <th className="py-2.5 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('probability')}
                    className="inline-flex items-center gap-1 hover:text-slate-200 whitespace-nowrap"
                  >
                    Conversion Prob
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3">Priority</th>
                <th className="py-2.5 px-3">Engagement Status</th>
                <th className="py-2.5 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('modelAgreement')}
                    className="inline-flex items-center gap-1 hover:text-slate-200 whitespace-nowrap"
                  >
                    Model Agreement
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('activity_velocity_score')}
                    className="inline-flex items-center gap-1 hover:text-slate-200 whitespace-nowrap"
                  >
                    Velocity
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-4 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('data_completeness_score')}
                    className="inline-flex items-center gap-1 hover:text-slate-200 whitespace-nowrap"
                  >
                    Completeness
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-sm">
              {pageItems.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 px-4 text-center">
                    <div className="text-sm font-medium text-slate-300">
                      No leads match your current filter selection
                    </div>
                    <p className="text-xs text-slate-400 mt-1">
                      Adjust search terms or clear active category and status filters.
                    </p>
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="mt-4 px-4 py-2 text-xs font-medium bg-indigo-600 hover:bg-indigo-500 text-white rounded-md transition-colors"
                    >
                      Clear All Filters
                    </button>
                  </td>
                </tr>
              ) : (
                pageItems.map((lead) => {
                  const out = lead[activeModel];
                  return (
                    <tr
                      key={lead.lead_id}
                      onClick={() => onSelectLead(lead)}
                      className="hover:bg-slate-800/50 cursor-pointer transition-colors"
                    >
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-slate-100 leading-tight">
                          {lead.name}
                        </div>
                        <div className="text-xs text-slate-400 mt-0.5 flex items-center gap-1.5">
                          <span className="font-mono text-slate-400">{lead.lead_id}</span>
                          <span aria-hidden="true">·</span>
                          <span className="truncate max-w-[180px]">{lead.company}</span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-xs text-slate-300 whitespace-nowrap">
                        {lead.enquiry_category}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        <div className="font-semibold text-slate-100">
                          {(out.probability * 100).toFixed(1)}%
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {(out.confidenceInterval[0] * 100).toFixed(0)}–
                          {(out.confidenceInterval[1] * 100).toFixed(0)}% CI
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <PriorityBadge tier={out.priorityTier} />
                      </td>
                      <td className="py-2.5 px-3">
                        <StatusLabel status={out.engagementStatus} />
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs">
                        <span
                          className={
                            lead.modelDisagreementFlag ? 'text-amber-400' : 'text-slate-300'
                          }
                        >
                          {(lead.modelAgreement * 100).toFixed(1)}%
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs text-slate-300">
                        {lead.activity_velocity_score.toFixed(1)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs">
                        <span className="inline-flex items-center justify-end gap-1">
                          {out.uncertaintyFlag && (
                            <AlertTriangle
                              className="w-3.5 h-3.5 text-amber-400"
                              aria-label="Sparse historical record"
                            />
                          )}
                          <span
                            className={
                              out.uncertaintyFlag ? 'text-amber-300' : 'text-slate-300'
                            }
                          >
                            {lead.data_completeness_score}%
                          </span>
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="px-4 py-3 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
          <span className="font-mono tabular-nums">
            Page {safePage} of {totalPages}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-slate-800 bg-slate-950 text-slate-200 hover:bg-slate-800 disabled:opacity-40 disabled:pointer-events-none transition-colors"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              Previous
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-slate-800 bg-slate-950 text-slate-200 hover:bg-slate-800 disabled:opacity-40 disabled:pointer-events-none transition-colors"
            >
              Next
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
