import React, { useState } from 'react';
import {
  TrendingUp,
  Users,
  Briefcase,
  AlertCircle,
  Trophy,
  ArrowRight,
  CheckCircle2,
} from 'lucide-react';
import { KpiCard } from '@/components/ui/KpiCard';
import { Surface, SurfaceHeader } from '@/components/ui/Surface';
import { SectionTabs } from '@/components/ui/SectionTabs';
import { FunnelChart, DonutChart, ProgressMeter } from '@/components/ui/Charts';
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
}: CrmDashboardViewProps) {
  const [dateRange, setDateRange] = useState<DateRange>('MONTH');

  const todayStr = new Date().toISOString().slice(0, 10);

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

  const stageMeta = [
    { key: 'NEW_LEAD', label: 'New Lead', color: '#64748B' },
    { key: 'CONTACTED', label: 'Contacted', color: '#475569' },
    { key: 'QUALIFIED', label: 'Qualified', color: '#334155' },
    { key: 'PROPOSAL', label: 'Proposal', color: '#1B2436' },
    { key: 'NEGOTIATION', label: 'Negotiation', color: '#E03616' },
    { key: 'CLOSED_WON', label: 'Closed Won', color: '#0F766E' },
  ];

  const funnelStages = stageMeta.map((st) => {
    const matched = deals.filter((d) => d.stage === st.key);
    return {
      label: st.label,
      count: matched.length,
      value: matched.reduce((sum, d) => sum + d.value, 0),
      color: st.color,
    };
  });

  const outcomeSegments = [
    { label: 'Active pipeline', value: totalPipelineKes, color: '#1B2436' },
    { label: 'Closed won', value: totalWonRevenueKes, color: '#0F766E' },
    {
      label: 'Closed lost',
      value: lostDeals.reduce((sum, d) => sum + d.value, 0),
      color: '#CBD5E1',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="text-[13px] text-[#64748B]">
          Sales velocity, weighted opportunity forecasting, and rep quota attainment.
        </div>
        <SectionTabs
          variant="segmented"
          activeId={dateRange}
          onChange={setDateRange}
          items={[
            { id: 'TODAY', label: 'Today' },
            { id: 'WEEK', label: 'Week' },
            { id: 'MONTH', label: 'Month' },
            { id: 'QUARTER', label: 'Quarter' },
            { id: 'YTD', label: 'YTD' },
          ]}
        />
      </div>

      {/* KPI Strip — non-truncated financial values */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 gap-4">
        <KpiCard
          emphasis="slate"
          label="Active pipeline"
          value={formatKES(totalPipelineKes)}
          context={`${activeDeals.length} open deals`}
          icon={<Briefcase size={16} />}
          onClick={() => onNavigateTab('deals')}
        />
        <KpiCard
          label="Weighted forecast"
          value={formatKES(weightedForecastKes)}
          context="Probability-weighted"
          icon={<TrendingUp size={16} />}
        />
        <KpiCard
          label="Won revenue"
          value={formatKES(totalWonRevenueKes)}
          delta={`${wonDeals.length} closed`}
          deltaTone="positive"
          icon={<Trophy size={16} />}
        />
        <KpiCard
          label="Win rate"
          value={`${winRate}%`}
          context={`${wonDeals.length} won · ${lostDeals.length} lost`}
          icon={<CheckCircle2 size={16} />}
        />
        <KpiCard
          label="Active accounts"
          value={activeAccountsCount}
          context="Enterprise clients"
          icon={<Users size={16} />}
          onClick={() => onNavigateTab('customers')}
        />
        <KpiCard
          label="Overdue tasks"
          value={overdueCount}
          delta={overdueCount > 0 ? 'Needs attention' : 'On track'}
          deltaTone={overdueCount > 0 ? 'negative' : 'positive'}
          icon={<AlertCircle size={16} />}
          onClick={() => onNavigateTab('tasks')}
        />
      </div>

      {/* Main Analytics Row */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <Surface className="xl:col-span-7 flex flex-col">
          <SurfaceHeader
            title="Opportunity funnel"
            description="Volume and total deal value across commercial pipeline stages."
            actions={
              <button
                type="button"
                onClick={() => onNavigateTab('deals')}
                className="text-[12.5px] font-semibold text-[#E03616] hover:text-[#C42B0F] inline-flex items-center gap-1 cursor-pointer"
              >
                Open board <ArrowRight size={13} />
              </button>
            }
          />
          <div className="p-5 sm:p-6 flex-1">
            <FunnelChart stages={funnelStages} valueFormatter={(v) => formatKES(v)} />
          </div>
        </Surface>

        <Surface className="xl:col-span-5 flex flex-col">
          <SurfaceHeader
            title="Pipeline mix"
            description="Open opportunity value versus decided outcomes."
          />
          <div className="p-5 sm:p-6 flex-1 flex items-center">
            <DonutChart
              className="w-full"
              size={156}
              centerLabel="Win rate"
              centerValue={`${winRate}%`}
              valueFormatter={(v) => formatKES(v)}
              segments={outcomeSegments}
            />
          </div>
        </Surface>
      </div>

      {/* Quota Attainment + Recent Activity */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <Surface className="xl:col-span-5">
          <SurfaceHeader
            title="Sales rep quota attainment"
            description="Monthly target versus realized revenue."
          />
          <div className="p-5 space-y-5">
            {salesReps.map((rep) => {
              const attainment = Math.round((rep.achievedRevenueKes / rep.monthlyQuotaKes) * 100);
              return (
                <div key={rep.id} className="space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="h-8 w-8 rounded-full bg-[#1B2436] text-white flex items-center justify-center font-semibold text-[11px] shrink-0">
                        {rep.avatar}
                      </div>
                      <div className="min-w-0">
                        <div className="text-[13px] font-semibold text-[#0F172A] truncate">
                          {rep.name}
                        </div>
                        <div className="text-[11.5px] text-[#8393A7] truncate">
                          {rep.role} · {rep.winRatePercentage}% win rate
                        </div>
                      </div>
                    </div>
                    <span className="text-[13px] font-bold text-[#0F172A] tabular-nums shrink-0">
                      {attainment}%
                    </span>
                  </div>
                  <ProgressMeter
                    label={`Closed ${formatKES(rep.achievedRevenueKes)}`}
                    valueLabel={`Target ${formatKES(rep.monthlyQuotaKes)}`}
                    percent={attainment}
                    color={attainment >= 80 ? '#0F766E' : attainment >= 60 ? '#E03616' : '#1B2436'}
                  />
                </div>
              );
            })}
          </div>
        </Surface>

        <Surface className="xl:col-span-7">
          <SurfaceHeader
            title="Recent commercial activity"
            description={`${activities.length} recorded customer, deal, and task events.`}
          />
          <div className="divide-y divide-[#F1F5F9]">
            {activities.slice(0, 6).map((act) => (
              <div
                key={act.id}
                className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-start justify-between gap-2 text-[12.5px] hover:bg-[#F8FAFC] transition-colors"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="font-semibold text-[#0F172A]">{act.title}</span>
                    {act.entityName && (
                      <span className="text-[#64748B]">· {act.entityName}</span>
                    )}
                  </div>
                  <p className="mt-1 text-[12px] text-[#64748B] leading-relaxed">
                    {act.description}
                  </p>
                </div>
                <div className="sm:text-right shrink-0 text-[11.5px] text-[#8393A7]">
                  <div className="font-medium text-[#334155]">{act.user}</div>
                  <div className="font-mono text-[11px]">{act.timestamp}</div>
                </div>
              </div>
            ))}
          </div>
        </Surface>
      </div>
    </div>
  );
}
