import React, { useState } from 'react';
import {
  BarChart3,
  TrendingUp,
  DollarSign,
  Users,
  Briefcase,
  CheckSquare,
  AlertCircle,
  Trophy,
  ArrowRight,
  Calendar,
  Filter,
  CheckCircle2,
  Clock,
  Layers,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { KPICard, KPICardGrid } from '@/components/ui/KPICard';
import { Progress } from '@/components/ui/Progress';
import {
  CustomerRecord,
  DealRecord,
  TaskRecord,
  SalesRepRecord,
  ActivityLogRecord,
} from '@/types';
import { formatKES } from '@/lib/utils';

interface CrmDashboardViewProps {
  customers: CustomerRecord[];
  deals: DealRecord[];
  tasks: TaskRecord[];
  salesReps: SalesRepRecord[];
  activities: ActivityLogRecord[];
  onNavigateTab: (tab: 'dashboard' | 'customers' | 'deals' | 'tasks') => void;
  onSelectCustomer?: (customer: CustomerRecord) => void;
}

type DateRange = 'TODAY' | 'WEEK' | 'MONTH' | 'QUARTER' | 'YTD';

export function CrmDashboardView({
  customers,
  deals,
  tasks,
  salesReps,
  activities,
  onNavigateTab,
  onSelectCustomer,
}: CrmDashboardViewProps) {
  const [dateRange, setDateRange] = useState<DateRange>('MONTH');

  const todayStr = new Date().toISOString().slice(0, 10);

  // Calculations
  const activeDeals = deals.filter((d) => d.stage !== 'CLOSED_WON' && d.stage !== 'CLOSED_LOST');
  const wonDeals = deals.filter((d) => d.stage === 'CLOSED_WON');
  const lostDeals = deals.filter((d) => d.stage === 'CLOSED_LOST');

  const totalPipelineKes = activeDeals.reduce((sum, d) => sum + d.value, 0);
  const weightedForecastKes = activeDeals.reduce(
    (sum, d) => sum + (d.value * (d.winProbability || 0)) / 100,
    0
  );
  const totalWonRevenueKes = wonDeals.reduce((sum, d) => sum + d.value, 0);

  const totalDecided = wonDeals.length + lostDeals.length;
  const winRate = totalDecided > 0 ? Math.round((wonDeals.length / totalDecided) * 100) : 75;

  const activeAccountsCount = customers.filter((c) => c.status === 'ACTIVE').length;
  const overdueCount = tasks.filter(
    (t) => t.status !== 'COMPLETED' && t.dueDate < todayStr
  ).length;

  // Funnel calculations
  const STAGE_KEYS = [
    { key: 'NEW_LEAD', label: 'New Lead' },
    { key: 'CONTACTED', label: 'Contacted' },
    { key: 'QUALIFIED', label: 'Qualified' },
    { key: 'PROPOSAL', label: 'Proposal' },
    { key: 'NEGOTIATION', label: 'Negotiation' },
    { key: 'CLOSED_WON', label: 'Closed Won' },
  ];

  const maxStageValue = Math.max(
    ...STAGE_KEYS.map((s) => {
      const match = deals.filter((d) => d.stage === s.key);
      return match.reduce((sum, d) => sum + d.value, 0);
    }),
    1
  );

  const kpiCards = [
    {
      label: 'Active Pipeline',
      value: formatKES(totalPipelineKes),
      subtitle: `${activeDeals.length} open opportunities`,
      icon: <Briefcase size={14} />,
      iconColor: '#1B2436',
      trend: { value: 12, label: 'vs last month', isPositive: true },
      onClick: () => onNavigateTab('deals'),
    },
    {
      label: 'Weighted Forecast',
      value: formatKES(weightedForecastKes),
      subtitle: 'Factored by stage win probability',
      icon: <TrendingUp size={14} />,
      iconColor: '#047857',
      trend: { value: 8, label: 'vs last month', isPositive: true },
    },
    {
      label: 'Won Revenue',
      value: formatKES(totalWonRevenueKes),
      subtitle: `${wonDeals.length} executed contracts`,
      icon: <Trophy size={14} />,
      iconColor: '#E03616',
      trend: { value: 15, label: 'vs last month', isPositive: true },
      onClick: () => onNavigateTab('deals'),
    },
    {
      label: 'Win Rate',
      value: `${winRate}%`,
      subtitle: `${wonDeals.length} won vs ${lostDeals.length} lost`,
      icon: <CheckCircle2 size={14} />,
      iconColor: '#1B2436',
      trend: { value: 3, label: 'pp vs last month', isPositive: true },
    },
    {
      label: 'Active Accounts',
      value: activeAccountsCount,
      subtitle: 'Kenya enterprise clients',
      icon: <Users size={14} />,
      iconColor: '#1B2436',
      trend: { value: 5, label: 'new this quarter', isPositive: true },
      onClick: () => onNavigateTab('customers'),
    },
    {
      label: 'Overdue Tasks',
      value: overdueCount,
      subtitle: overdueCount > 0 ? 'Requires prompt attention' : 'All tasks current',
      icon: <AlertCircle size={14} />,
      iconColor: overdueCount > 0 ? '#E03616' : '#94A3B8',
      trend: { value: overdueCount > 0 ? -2 : 0, label: overdueCount > 0 ? 'urgent' : 'clear', isPositive: overdueCount === 0 },
      onClick: () => onNavigateTab('tasks'),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Date Filter & Executive Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-white p-4 rounded-xl border border-[#D8E2EC] shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-[#0F172A] flex items-center gap-2">
              <BarChart3 className="text-[#E03616]" size={18} />
              CRM Pipeline Intelligence & Performance Dashboard
            </h2>
            <Badge variant="secondary">Real-Time</Badge>
          </div>
          <p className="mt-0.5 text-xs text-[#54657E]">
            Executive sales velocity, weighted opportunity forecasting, and sales representative quota attainment.
          </p>
        </div>

        {/* Date Filter Pills */}
        <div className="flex items-center gap-1 bg-[#F8FAFC] p-1 rounded-lg border border-[#D8E2EC]">
          {([
            { id: 'TODAY', label: 'Today' },
            { id: 'WEEK', label: 'This Week' },
            { id: 'MONTH', label: 'This Month' },
            { id: 'QUARTER', label: 'This Quarter' },
            { id: 'YTD', label: 'YTD' },
          ] as const).map((item) => (
            <button
              key={item.id}
              onClick={() => setDateRange(item.id)}
              className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                dateRange === item.id
                  ? 'bg-[#1B2436] text-white shadow-xs'
                  : 'text-[#54657E] hover:text-[#0F172A]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Cards Strip */}
      <KPICardGrid cards={kpiCards} columns={5} gap={3} />

      {/* Main Grid: Funnel Stages & Sales Rep Leaderboard */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column: Funnel Stage Visualizer */}
        <div className="lg:col-span-7 rounded-xl border border-[#D8E2EC] bg-white p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-[#D8E2EC] pb-3">
            <div>
              <h3 className="font-bold text-sm text-[#0F172A]">Sales Opportunity Funnel</h3>
              <p className="text-xs text-[#54657E]">Volume and total value by commercial stage</p>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onNavigateTab('deals')}
              className="flex items-center gap-1"
            >
              Kanban View <ArrowRight size={12} />
            </Button>
          </div>

          <div className="space-y-3 pt-1">
            {STAGE_KEYS.map((st) => {
              const stageDeals = deals.filter((d) => d.stage === st.key);
              const stageValue = stageDeals.reduce((sum, d) => sum + d.value, 0);
              const percentage = Math.round((stageValue / maxStageValue) * 100);

              return (
                <div key={st.key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#0F172A] flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full bg-[#1B2436]" />
                      {st.label} ({stageDeals.length})
                    </span>
                    <span className="font-mono font-bold text-[#E03616] tabular-nums">
                      {formatKES(stageValue)}
                    </span>
                  </div>

                  <div className="w-full h-3 rounded-full bg-[#F0F4F8] overflow-hidden border border-[#D8E2EC]">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        st.key === 'CLOSED_WON' ? 'bg-emerald-600' : 'bg-[#1B2436]'
                      }`}
                      style={{ width: `${Math.max(6, percentage)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Column: Sales Rep Quota Leaderboard */}
        <div className="lg:col-span-5 rounded-xl border border-[#D8E2EC] bg-white p-5 shadow-xs space-y-4">
          <div className="border-b border-[#D8E2EC] pb-3 flex items-center justify-between">
            <div>
              <h3 className="font-bold text-sm text-[#0F172A]">Sales Rep Quota Attainment</h3>
              <p className="text-xs text-[#54657E]">Monthly target vs realized revenue</p>
            </div>
            <Badge variant="frost">Team Quotas</Badge>
          </div>

          <div className="space-y-3">
            {salesReps.map((rep) => {
              const attainment = Math.round((rep.achievedRevenueKes / rep.monthlyQuotaKes) * 100);

              return (
                <div
                  key={rep.id}
                  className="p-3.5 rounded-xl border border-[#D8E2EC] bg-[#F8FAFC] space-y-2 hover:border-[#CAD6E2] transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="h-8 w-8 rounded-full bg-[#1B2436] text-white flex items-center justify-center font-bold text-xs shadow-xs">
                        {rep.avatar}
                      </div>
                      <div>
                        <h4 className="font-bold text-xs text-[#0F172A]">{rep.name}</h4>
                        <span className="text-[10px] text-[#64748B]">{rep.role}</span>
                      </div>
                    </div>

                    <div className="text-right font-mono">
                      <span className="text-xs font-bold text-[#0F172A] block">
                        {attainment}%
                      </span>
                      <span className="text-[10px] text-emerald-700 font-semibold">
                        {rep.winRatePercentage}% Win Rate
                      </span>
                    </div>
                  </div>

                  {/* Quota Progress Bar */}
                  <Progress
                    value={Math.min(100, attainment)}
                    max={100}
                    size="sm"
                    variant={attainment >= 80 ? 'success' : attainment >= 60 ? 'warning' : 'default'}
                    showLabel
                    label={`Target: ${formatKES(rep.monthlyQuotaKes)}`}
                    className="w-full"
                  />

                  <div className="flex items-center justify-between text-[11px] text-[#54657E] font-mono">
                    <span>Target: {formatKES(rep.monthlyQuotaKes)}</span>
                    <span className="font-semibold text-[#0F172A]">
                      Closed: {formatKES(rep.achievedRevenueKes)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom Stream: Recent CRM Touchpoints & Activity Logs */}
      <div className="rounded-xl border border-[#D8E2EC] bg-white p-5 shadow-xs space-y-3">
        <div className="flex items-center justify-between border-b border-[#D8E2EC] pb-3">
          <div className="flex items-center gap-2">
            <Clock size={16} className="text-[#E03616]" />
            <h3 className="font-bold text-sm text-[#0F172A]">Recent Commercial Activity & Audit Trail</h3>
          </div>
          <span className="text-[11px] text-[#64748B] font-mono">
            {activities.length} logged events
          </span>
        </div>

        <div className="divide-y divide-[#D8E2EC]">
          {activities.slice(0, 5).map((act) => (
            <div key={act.id} className="py-2.5 flex items-start justify-between gap-4 text-xs">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-[#0F172A]">{act.title}</span>
                  {act.entityName && (
                    <span className="text-[#54657E] font-medium font-mono text-[11px]">
                      · {act.entityName}
                    </span>
                  )}
                  <Badge variant="frost" className="text-[9px] py-0">
                    {act.type}
                  </Badge>
                </div>
                <p className="mt-0.5 text-[#54657E] text-[11px] leading-relaxed">
                  {act.description}
                </p>
              </div>

              <div className="text-right shrink-0 text-[#64748B] font-mono text-[10px]">
                <span className="block font-medium text-[#1B2436]">{act.user}</span>
                <span>{act.timestamp}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}