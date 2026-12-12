import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Activity,
  BarChart3,
  BookOpen,
  Code2,
  Download,
  LayoutDashboard,
  Menu,
  RefreshCw,
  Send,
  Table2,
  X,
} from 'lucide-react';
import { exportLeadsToCsv, generateSyntheticLeads } from './engine/datasetGenerator';
import { evaluateModelPerformance, scoreAllLeads } from './engine/predictiveModels';
import { DispatchLogEntry, ModelType, ScoredLead } from './types/leads';
import { ExecutiveOverview } from './components/ExecutiveOverview';
import { LeadIntelligenceTable } from './components/LeadIntelligenceTable';
import { LeadDeepDiveDrawer } from './components/LeadDeepDiveDrawer';
import { GhostingSimulator } from './components/GhostingSimulator';
import { ReactivationStudio } from './components/ReactivationStudio';
import { PredictionApiPlayground } from './components/PredictionApiPlayground';
import { ModelEvaluationView } from './components/ModelEvaluationView';
import { MethodologyModal } from './components/MethodologyModal';

type ViewId =
  | 'overview'
  | 'leads'
  | 'ghosting'
  | 'reactivation'
  | 'api'
  | 'evaluation';

const NAV_ITEMS: Array<{
  id: ViewId;
  label: string;
  title: string;
  subtitle: string;
  icon: typeof LayoutDashboard;
}> = [
  {
    id: 'overview',
    label: 'Executive Overview',
    title: 'Executive Overview & Segmentation',
    subtitle: 'Cohort pipeline distribution, conversion probability histogram, and category matrix',
    icon: LayoutDashboard,
  },
  {
    id: 'leads',
    label: 'Lead Intelligence',
    title: 'Lead Intelligence & Prediction Table',
    subtitle: 'Searchable 5,000-lead scoring grid with SHAP driver attributions',
    icon: Table2,
  },
  {
    id: 'ghosting',
    label: 'Ghosting Simulator',
    title: 'Dynamic Re-Scoring & Ghosting Simulator',
    subtitle: 'Simulate unanswered follow-up decay and generate non-pushy recovery plays',
    icon: Activity,
  },
  {
    id: 'reactivation',
    label: 'Reactivation Studio',
    title: 'LLM Reactivation Studio',
    subtitle: 'Targeted multi-channel outreach for dormant high-fit accounts',
    icon: Send,
  },
  {
    id: 'api',
    label: 'Prediction API Lab',
    title: 'Interactive Prediction API Playground',
    subtitle: 'Live JSON scoring request/response simulator with uncertainty flags',
    icon: Code2,
  },
  {
    id: 'evaluation',
    label: 'Model Evaluation',
    title: 'Model Evaluation & Error Analysis',
    subtitle: 'XGBoost vs. Calibrated Logistic Regression benchmarks, confusion matrices, and fairness audit',
    icon: BarChart3,
  },
];

export default function App() {
  const [seed, setSeed] = useState<number>(20261211);
  const [activeView, setActiveView] = useState<ViewId>('overview');
  const [activeModel, setActiveModel] = useState<ModelType>('xgboost');
  const [selectedLead, setSelectedLead] = useState<ScoredLead | null>(null);
  const [leadStatusFilter, setLeadStatusFilter] = useState<string>('All');
  const [methodologyOpen, setMethodologyOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [dispatchLog, setDispatchLog] = useState<DispatchLogEntry[]>([]);

  const handleLogDispatch = (entry: DispatchLogEntry) => {
    setDispatchLog((prev) => [entry, ...prev]);
  };

  const scoredLeads = useMemo(() => {
    const raw = generateSyntheticLeads(5000, seed);
    return scoreAllLeads(raw);
  }, [seed]);

  const xgbMetrics = useMemo(
    () => evaluateModelPerformance(scoredLeads, 'xgboost'),
    [scoredLeads]
  );

  const logregMetrics = useMemo(
    () => evaluateModelPerformance(scoredLeads, 'logreg'),
    [scoredLeads]
  );

  const activeMetrics = activeModel === 'xgboost' ? xgbMetrics : logregMetrics;
  const activeNav = NAV_ITEMS.find((item) => item.id === activeView) ?? NAV_ITEMS[0];

  const handleRegenerate = () => {
    setSelectedLead(null);
    setSeed((prev) => prev + 7919);
  };

  const handleExportCsv = () => {
    const csv = exportLeadsToCsv(
      scoredLeads.map((l) => ({
        lead_id: l.lead_id,
        name: l.name,
        company: l.company,
        enquiry_category: l.enquiry_category,
        days_since_first_touch: l.days_since_first_touch,
        days_since_last_activity: l.days_since_last_activity,
        avg_call_duration_mins: l.avg_call_duration_mins,
        avg_response_time_hrs: l.avg_response_time_hrs,
        message_engagement_rate: l.message_engagement_rate,
        followup_count: l.followup_count,
        unanswered_followups: l.unanswered_followups,
        activity_velocity_score: l.activity_velocity_score,
        data_completeness_score: l.data_completeness_score,
        actual_converted: l.actual_converted,
        activeProbability: l[activeModel].probability,
        priorityTier: l[activeModel].priorityTier,
        engagementStatus: l[activeModel].engagementStatus,
      }))
    );

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `grownest_leadpulse_${activeModel}_5000.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleNavigateToSegment = (status: string) => {
    setLeadStatusFilter(status);
    setActiveView('leads');
  };

  const handleSelectNav = (id: ViewId) => {
    if (id === 'leads') {
      setLeadStatusFilter('All');
    }
    setActiveView(id);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex">
      {/* Desktop Sidebar (256px) */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-slate-900/95 border-r border-slate-800">
        <div className="h-16 px-5 flex items-center gap-2.5 border-b border-slate-800">
          <div className="w-7 h-7 rounded-lg bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center shrink-0">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              className="w-4 h-4 text-indigo-400"
              aria-hidden="true"
            >
              <path
                d="M4 16L9 11L13 14L20 7"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M15 7H20V12"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <span className="font-display text-sm font-bold tracking-tight text-slate-100 whitespace-nowrap">
            Grownest LeadPulse AI
          </span>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectNav(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-indigo-600/15 text-indigo-300 border border-indigo-500/30'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60 border border-transparent'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-800 space-y-2">
          <button
            type="button"
            onClick={() => setMethodologyOpen(true)}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-300 hover:text-slate-100 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 rounded-md transition-colors whitespace-nowrap"
          >
            <BookOpen className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
            <span>Methodology &amp; Architecture</span>
          </button>
          <div className="px-3 py-1 text-[11px] text-slate-500 tabular-nums">
            5,000 records · Point-in-time verified
          </div>
        </div>
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/80"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 bg-slate-900 border-r border-slate-800 flex flex-col h-full">
            <div className="h-16 px-4 flex items-center justify-between border-b border-slate-800">
              <span className="font-display text-sm font-bold text-slate-100">
                Grownest LeadPulse AI
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation"
                className="p-1.5 text-slate-400 hover:text-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectNav(item.id)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-indigo-600/15 text-indigo-300 border border-indigo-500/30'
                        : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60 border border-transparent'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-3 border-t border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setMethodologyOpen(true);
                }}
                className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-300 bg-slate-950 border border-slate-800 rounded-md"
              >
                <BookOpen className="w-3.5 h-3.5 text-indigo-400" />
                <span>Methodology &amp; Architecture</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0 bg-[radial-gradient(ellipse_at_top,_rgba(79,70,229,0.08),_transparent_55%)]">
        {/* Top Workspace Bar */}
        <header className="sticky top-0 z-30 h-16 bg-slate-950/85 backdrop-blur-md border-b border-slate-800/90 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-1.5 rounded-md text-slate-400 hover:text-slate-100 hover:bg-slate-800"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-semibold text-slate-100 truncate">
                {activeNav.title}
              </h1>
              <p className="hidden md:block text-xs text-slate-400 truncate">
                {activeNav.subtitle}
              </p>
            </div>
          </div>

          {/* Global Model Switcher + Dataset Controls */}
          <div className="flex items-center gap-2.5 shrink-0">
            <div
              className="hidden sm:flex items-center bg-slate-900 border border-slate-800 rounded-md p-0.5"
              role="group"
              aria-label="Active Predictive Model"
            >
              <button
                type="button"
                onClick={() => setActiveModel('xgboost')}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                  activeModel === 'xgboost'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Model A · XGBoost
              </button>
              <button
                type="button"
                onClick={() => setActiveModel('logreg')}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                  activeModel === 'logreg'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Model B · LogReg
              </button>
            </div>

            <button
              type="button"
              onClick={handleRegenerate}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-800 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5 text-slate-400" />
              <span className="hidden md:inline">Regenerate</span>
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-800 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5 text-emerald-400" />
              <span className="hidden md:inline">Export CSV</span>
            </button>
          </div>
        </header>

        {/* Mobile Model Switcher */}
        <div className="sm:hidden px-4 py-2.5 border-b border-slate-800 bg-slate-900/50 flex items-center justify-between gap-2">
          <span className="text-xs text-slate-400">Active Model:</span>
          <div className="flex items-center bg-slate-900 border border-slate-800 rounded-md p-0.5">
            <button
              type="button"
              onClick={() => setActiveModel('xgboost')}
              className={`px-2.5 py-1 text-xs font-medium rounded ${
                activeModel === 'xgboost'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400'
              }`}
            >
              XGBoost
            </button>
            <button
              type="button"
              onClick={() => setActiveModel('logreg')}
              className={`px-2.5 py-1 text-xs font-medium rounded ${
                activeModel === 'logreg'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400'
              }`}
            >
              LogReg
            </button>
          </div>
        </div>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          <motion.div
            key={activeView}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          >
            {activeView === 'overview' && (
              <ExecutiveOverview
                leads={scoredLeads}
                activeModel={activeModel}
                metrics={activeMetrics}
                onNavigateToSegment={handleNavigateToSegment}
              />
            )}

            {activeView === 'leads' && (
              <LeadIntelligenceTable
                key={`${seed}-${leadStatusFilter}`}
                leads={scoredLeads}
                activeModel={activeModel}
                initialStatusFilter={leadStatusFilter}
                onSelectLead={(lead) => setSelectedLead(lead)}
              />
            )}

            {activeView === 'ghosting' && (
              <GhostingSimulator
                key={seed}
                leads={scoredLeads}
                activeModel={activeModel}
                dispatchLog={dispatchLog}
                onLogDispatch={handleLogDispatch}
              />
            )}

            {activeView === 'reactivation' && (
              <ReactivationStudio
                key={seed}
                leads={scoredLeads}
                activeModel={activeModel}
                dispatchLog={dispatchLog}
                onLogDispatch={handleLogDispatch}
              />
            )}

            {activeView === 'api' && (
              <PredictionApiPlayground activeModel={activeModel} />
            )}

            {activeView === 'evaluation' && (
              <ModelEvaluationView
                leads={scoredLeads}
                xgbMetrics={xgbMetrics}
                logregMetrics={logregMetrics}
                activeModel={activeModel}
                onSelectActiveModel={setActiveModel}
              />
            )}
          </motion.div>
        </main>
      </div>

      {/* Lead Deep-Dive Drawer */}
      <LeadDeepDiveDrawer
        lead={selectedLead}
        activeModel={activeModel}
        onClose={() => setSelectedLead(null)}
      />

      {/* Methodology & Architecture Modal */}
      <MethodologyModal
        open={methodologyOpen}
        onClose={() => setMethodologyOpen(false)}
      />
    </div>
  );
}
