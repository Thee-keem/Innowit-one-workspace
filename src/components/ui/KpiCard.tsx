import * as React from 'react';
import { cn } from '@/lib/utils';

export interface KpiCardProps {
  label: string;
  value: React.ReactNode;
  context?: React.ReactNode;
  delta?: string;
  deltaTone?: 'positive' | 'negative' | 'neutral' | 'warning';
  icon?: React.ReactNode;
  sparkline?: React.ReactNode;
  emphasis?: 'default' | 'slate' | 'accent';
  onClick?: () => void;
  className?: string;
}

const deltaClasses: Record<NonNullable<KpiCardProps['deltaTone']>, string> = {
  positive: 'text-emerald-700',
  negative: 'text-[#C42B0F]',
  warning: 'text-amber-700',
  neutral: 'text-[#64748B]',
};

export function KpiCard({
  label,
  value,
  context,
  delta,
  deltaTone = 'neutral',
  icon,
  sparkline,
  emphasis = 'default',
  onClick,
  className,
}: KpiCardProps) {
  const isInteractive = Boolean(onClick);
  const Wrapper = isInteractive ? 'button' : 'div';

  const surfaceClass =
    emphasis === 'slate'
      ? 'bg-[#141D2E] border-[#24324B] text-white shadow-[0_6px_20px_-8px_rgba(15,23,42,0.35)]'
      : emphasis === 'accent'
      ? 'bg-white border-[#E03616]/25 shadow-[0_1px_3px_rgba(224,54,22,0.06)]'
      : 'bg-white border-[#E6ECF2] shadow-[0_1px_3px_rgba(15,23,42,0.04),0_1px_2px_-1px_rgba(15,23,42,0.02)]';

  return (
    <Wrapper
      type={isInteractive ? 'button' : undefined}
      onClick={onClick}
      className={cn(
        'w-full rounded-2xl border p-4 sm:p-5 text-left transition-all duration-150 flex flex-col justify-between gap-3 min-w-0',
        surfaceClass,
        isInteractive &&
          (emphasis === 'slate'
            ? 'cursor-pointer hover:bg-[#1B263B]'
            : 'cursor-pointer hover:border-[#C2D0DE] hover:shadow-[0_6px_18px_-6px_rgba(15,23,42,0.08)]'),
        className
      )}
    >
      <div className="flex items-start justify-between gap-2 min-w-0">
        <span
          className={cn(
            'text-[12px] font-medium leading-snug',
            emphasis === 'slate' ? 'text-slate-300' : 'text-[#64748B]'
          )}
        >
          {label}
        </span>
        {icon && (
          <div
            className={cn(
              'h-8 w-8 rounded-lg flex items-center justify-center shrink-0',
              emphasis === 'slate'
                ? 'bg-white/10 text-slate-200'
                : emphasis === 'accent'
                ? 'bg-[#E03616]/[0.08] text-[#E03616]'
                : 'bg-[#F1F5F9] text-[#334155]'
            )}
          >
            {icon}
          </div>
        )}
      </div>

      <div className="flex items-end justify-between gap-3 min-w-0">
        <div
          className={cn(
            'text-[20px] sm:text-[23px] font-bold tracking-[-0.03em] leading-tight tabular-nums break-words min-w-0',
            emphasis === 'slate' ? 'text-white' : 'text-[#0F172A]'
          )}
        >
          {value}
        </div>
        {sparkline && <div className="shrink-0 pb-0.5">{sparkline}</div>}
      </div>

      {(context || delta) && (
        <div
          className={cn(
            'flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] leading-snug pt-2.5 border-t',
            emphasis === 'slate' ? 'border-white/10 text-slate-300' : 'border-[#F1F5F9] text-[#64748B]'
          )}
        >
          {delta && (
            <span
              className={cn(
                'font-semibold tabular-nums whitespace-nowrap',
                emphasis === 'slate' ? 'text-emerald-300' : deltaClasses[deltaTone]
              )}
            >
              {delta}
            </span>
          )}
          {delta && context && (
            <span aria-hidden="true" className={emphasis === 'slate' ? 'text-slate-500' : 'text-[#CBD5E1]'}>
              ·
            </span>
          )}
          {context && <span className="min-w-0">{context}</span>}
        </div>
      )}
    </Wrapper>
  );
}
