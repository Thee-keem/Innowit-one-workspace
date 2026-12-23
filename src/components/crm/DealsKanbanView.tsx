import React, { useState } from 'react';
import { Plus, Search, ArrowRight, ArrowLeft, Clock } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Surface } from '@/components/ui/Surface';
import {
  DealRecord,
  CustomerRecord,
  SalesRepRecord,
  DealStage,
} from '@/types';
import { formatKES } from '@/lib/utils';
import { CreateDealModal } from '@/components/crm/CreateDealModal';
import { DealOutcomeModal } from '@/components/crm/DealOutcomeModal';

interface DealsKanbanViewProps {
  deals: DealRecord[];
  customers: CustomerRecord[];
  salesReps: SalesRepRecord[];
  onCreateDeal: (deal: DealRecord) => void;
  onUpdateDealStage: (
    dealId: string,
    newStage: DealStage,
    lostReason?: string,
    lostNotes?: string,
    generateQuotation?: boolean
  ) => void;
  onSelectCustomer?: (customer: CustomerRecord) => void;
}

const STAGES: { id: DealStage; label: string; prob: number; tone: string }[] = [
  { id: 'NEW_LEAD', label: 'New Lead', prob: 20, tone: '#64748B' },
  { id: 'CONTACTED', label: 'Contacted', prob: 40, tone: '#475569' },
  { id: 'QUALIFIED', label: 'Qualified', prob: 60, tone: '#334155' },
  { id: 'PROPOSAL', label: 'Proposal', prob: 75, tone: '#1B2436' },
  { id: 'NEGOTIATION', label: 'Negotiation', prob: 90, tone: '#E03616' },
  { id: 'CLOSED_WON', label: 'Closed', prob: 100, tone: '#0F766E' },
];

export function DealsKanbanView({
  deals,
  customers,
  salesReps,
  onCreateDeal,
  onUpdateDealStage,
  onSelectCustomer,
}: DealsKanbanViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [repFilter, setRepFilter] = useState('ALL');
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [outcomeDeal, setOutcomeDeal] = useState<DealRecord | null>(null);

  const filteredDeals = deals.filter((d) => {
    const matchesSearch =
      d.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      d.customerName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      d.assignedToName.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesRep = repFilter === 'ALL' || d.assignedToId === repFilter;
    return matchesSearch && matchesRep;
  });

  const getStageDeals = (stageId: DealStage) => {
    if (stageId === 'CLOSED_WON') {
      return filteredDeals.filter(
        (d) => d.stage === 'CLOSED_WON' || d.stage === 'CLOSED_LOST'
      );
    }
    return filteredDeals.filter((d) => d.stage === stageId);
  };

  const advanceStage = (deal: DealRecord) => {
    const order: DealStage[] = [
      'NEW_LEAD',
      'CONTACTED',
      'QUALIFIED',
      'PROPOSAL',
      'NEGOTIATION',
      'CLOSED_WON',
    ];
    const currentIndex = order.indexOf(
      deal.stage === 'CLOSED_LOST' ? 'CLOSED_WON' : deal.stage
    );
    if (currentIndex < order.length - 1) {
      const nextStage = order[currentIndex + 1];
      if (nextStage === 'CLOSED_WON') {
        setOutcomeDeal(deal);
      } else {
        onUpdateDealStage(deal.id, nextStage);
      }
    }
  };

  const rollbackStage = (deal: DealRecord) => {
    const order: DealStage[] = [
      'NEW_LEAD',
      'CONTACTED',
      'QUALIFIED',
      'PROPOSAL',
      'NEGOTIATION',
      'CLOSED_WON',
    ];
    const currentIndex = order.indexOf(
      deal.stage === 'CLOSED_LOST' ? 'CLOSED_WON' : deal.stage
    );
    if (currentIndex > 0) {
      onUpdateDealStage(deal.id, order[currentIndex - 1]);
    }
  };

  const totalPipelineKes = filteredDeals
    .filter((d) => d.stage !== 'CLOSED_LOST')
    .reduce((sum, d) => sum + d.value, 0);

  return (
    <div className="space-y-5">
      <Surface padded className="p-4 sm:p-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#8393A7]" />
            <input
              type="text"
              placeholder="Search deals by title, customer, or sales rep..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-9 rounded-lg border border-[#E6ECF2] bg-[#F8FAFC] pl-9 pr-3 text-[12.5px] text-[#0F172A] placeholder-[#8393A7] focus:border-[#1B2436] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={repFilter}
              onChange={(e) => setRepFilter(e.target.value)}
              className="h-9 flex-1 sm:flex-none rounded-lg border border-[#E6ECF2] bg-[#F8FAFC] px-3 text-[12.5px] text-[#0F172A] focus:border-[#1B2436] focus:outline-none min-w-0"
            >
              <option value="ALL">All Sales Reps</option>
              {salesReps.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>

            <Button variant="primary" size="sm" onClick={() => setIsCreateModalOpen(true)}>
              <Plus size={14} />
              <span>New Deal</span>
            </Button>
          </div>
        </div>
      </Surface>

      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[12.5px] text-[#64748B]">
        <span>
          <strong className="text-[#0F172A]">{filteredDeals.length}</strong> opportunities across 6 stages
        </span>
        <span>
          Active pipeline:{' '}
          <strong className="text-[#0F172A] tabular-nums">{formatKES(totalPipelineKes)}</strong>
        </span>
      </div>

      {/* 6-Stage Responsive Board */}
      <div className="flex gap-3.5 overflow-x-auto snap-x snap-mandatory pb-4 min-h-[540px] 2xl:grid 2xl:grid-cols-6 2xl:overflow-x-visible">
        {STAGES.map((col, colIdx) => {
          const colDeals = getStageDeals(col.id);
          const colValue = colDeals.reduce((sum, d) => sum + d.value, 0);

          return (
            <div
              key={col.id}
              className="rounded-2xl border border-[#E6ECF2] bg-[#EDF2F7]/65 flex flex-col w-[270px] sm:w-[282px] shrink-0 snap-start 2xl:w-auto 2xl:min-w-0"
            >
              <div className="p-3.5 border-b border-[#E2E8F0]">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-[11px] font-mono text-[#8393A7]">0{colIdx + 1}</span>
                    <span className="font-semibold text-[13px] text-[#0F172A] truncate">
                      {col.label}
                    </span>
                  </div>
                  <span className="text-[11px] font-mono font-semibold text-[#475569] shrink-0">
                    {colDeals.length}
                  </span>
                </div>
                <div className="mt-2 h-1 w-full rounded-full bg-[#DCE4EE] overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${col.prob}%`, backgroundColor: col.tone }}
                  />
                </div>
                <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-[#64748B]">
                  <span>{col.prob}% prob</span>
                  <span className="font-semibold text-[#0F172A] tabular-nums whitespace-nowrap">
                    {formatKES(colValue)}
                  </span>
                </div>
              </div>

              <div className="flex-1 p-2.5 space-y-2.5 overflow-y-auto max-h-[640px]">
                {colDeals.length === 0 ? (
                  <div className="py-12 text-center text-[12px] text-[#8393A7]">
                    No deals here
                  </div>
                ) : (
                  colDeals.map((deal) => {
                    const isWon = deal.stage === 'CLOSED_WON';
                    const isLost = deal.stage === 'CLOSED_LOST';

                    return (
                      <div
                        key={deal.id}
                        className={`rounded-xl border p-3.5 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all hover:shadow-[0_6px_16px_-6px_rgba(15,23,42,0.12)] hover:border-[#C2D0DE] space-y-3 ${
                          isWon
                            ? 'border-emerald-200'
                            : isLost
                            ? 'border-rose-200 opacity-80'
                            : 'border-[#E6ECF2]'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                const matchedCust = customers.find(
                                  (c) => c.id === deal.customerId
                                );
                                if (matchedCust && onSelectCustomer)
                                  onSelectCustomer(matchedCust);
                              }}
                              className="text-[11.5px] font-medium text-[#64748B] hover:text-[#E03616] cursor-pointer truncate max-w-[140px] text-left"
                              title={deal.customerName}
                            >
                              {deal.customerName}
                            </button>
                            {isWon && <Badge variant="success">Won</Badge>}
                            {isLost && <Badge variant="danger">Lost</Badge>}
                          </div>
                          <h4 className="text-[13px] font-semibold text-[#0F172A] line-clamp-2 mt-1 leading-snug">
                            {deal.title}
                          </h4>
                        </div>

                        <div className="flex items-baseline justify-between gap-2 text-[12.5px]">
                          <span className="font-bold text-[#0F172A] tabular-nums">
                            {formatKES(deal.value)}
                          </span>
                          <span className="text-[11px] font-mono text-[#64748B]">
                            {deal.winProbability}%
                          </span>
                        </div>

                        <div className="flex items-center justify-between text-[11px] text-[#64748B]">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <div className="h-5 w-5 rounded-full bg-[#1B2436] text-white flex items-center justify-center font-semibold text-[9px] shrink-0">
                              {deal.assignedToAvatar}
                            </div>
                            <span className="truncate">{deal.assignedToName}</span>
                          </div>
                          <span className="font-mono text-[10.5px] flex items-center gap-1 shrink-0">
                            <Clock size={10} /> {deal.expectedCloseDate.slice(5)}
                          </span>
                        </div>

                        {isLost && deal.lostReason && (
                          <div className="text-[11px] text-rose-700 bg-rose-50 px-2.5 py-1.5 rounded-lg">
                            {deal.lostReason}
                          </div>
                        )}

                        <div className="flex items-center justify-between pt-2.5 border-t border-[#F1F5F9]">
                          {col.id !== 'NEW_LEAD' ? (
                            <button
                              type="button"
                              onClick={() => rollbackStage(deal)}
                              className="p-1.5 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] transition-colors cursor-pointer"
                              title="Move back a stage"
                              aria-label="Move deal back a stage"
                            >
                              <ArrowLeft size={13} />
                            </button>
                          ) : (
                            <span />
                          )}

                          {col.id !== 'CLOSED_WON' ? (
                            <button
                              type="button"
                              onClick={() => advanceStage(deal)}
                              className="px-2.5 py-1 rounded-lg bg-[#1B2436] text-white hover:bg-[#273552] transition-colors text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                            >
                              <span>Next</span>
                              <ArrowRight size={11} />
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setOutcomeDeal(deal)}
                              className="text-[11px] font-medium text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                            >
                              Change outcome
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>

      <CreateDealModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onCreateDeal={onCreateDeal}
        customers={customers}
        salesReps={salesReps}
      />

      <DealOutcomeModal
        isOpen={!!outcomeDeal}
        onClose={() => setOutcomeDeal(null)}
        deal={outcomeDeal}
        onConfirmOutcome={(dealId, outcome, lostReason, lostNotes, generateQuotation) => {
          onUpdateDealStage(dealId, outcome, lostReason, lostNotes, generateQuotation);
          setOutcomeDeal(null);
        }}
      />
    </div>
  );
}
