import * as React from 'react';
import { cn } from '@/lib/utils';
import { TrendingUp, TrendingDown, Minus } from 'lucide-react';

export interface KPICardProps {
  label: string;
  value: string | number;
  subtitle?: string;
  trend?: {
    value: number;
    label?: string;
    isPositive?: boolean;
  } | null;
  icon?: React.ReactNode;
  iconColor?: string;
  variant?: 'default' | 'elevated' | 'outlined';
  className?: string;
  onClick?: () => void;
}

export function KPICard({
  label,
  value,
  subtitle,
  trend,
  icon,
  iconColor = '#E03616',
  variant = 'default',
  className,
  onClick,
}: KPICardProps) {
  const variantStyles = {
    default: 'bg-white border border-[#D8E2EC] shadow-xs hover:shadow-sm hover:border-[#C4D2E0]',
    elevated: 'bg-white border border-transparent shadow-md hover:shadow-lg',
    outlined: 'bg-white border-2 border-[#D8E2EC] shadow-none hover:border-[#C4D2E0]',
  };

  return (
    <div
      className={cn(
        'rounded-xl p-5 transition-all duration-150',
        variantStyles[variant],
        onClick && 'cursor-pointer',
        className
      )}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={(e) => {
        if (onClick && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onClick();
        }
      }}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1 min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] mb-1.5">
            {label}
          </p>
          <div className="flex items-baseline gap-3 min-w-0 flex-wrap">
            <span className="text-xl font-bold text-[#0F172A] font-mono tabular-nums min-w-0 max-w-full">
              {value}
            </span>
            {trend && (
              <span
                className={cn(
                  'flex items-center gap-1 text-sm font-medium whitespace-nowrap',
                  trend.isPositive ? 'text-[#047857]' : trend.value === 0 ? 'text-[#64748B]' : 'text-[#B91C1C]'
                )}
              >
                {trend.isPositive ? (
                  <TrendingUp size={14} aria-hidden="true" />
                ) : trend.value === 0 ? (
                  <Minus size={14} aria-hidden="true" />
                ) : (
                  <TrendingDown size={14} aria-hidden="true" />
                )}
                <span>{Math.abs(trend.value)}%</span>
                {trend.label && <span className="text-[#94A3B8]">{trend.label}</span>}
              </span>
            )}
          </div>
          {subtitle && (
            <p className="mt-2 text-xs text-[#94A3B8]">{subtitle}</p>
          )}
        </div>
        {icon && (
          <div
            className="flex-shrink-0 w-12 h-12 rounded-xl flex items-center justify-center"
            style={{ backgroundColor: `${iconColor}15` }}
            aria-hidden="true"
          >
            <span style={{ color: iconColor }}>{icon}</span>
          </div>
        )}
      </div>
    </div>
  );
}

export interface KPICardGridProps {
  cards: KPICardProps[];
  columns?: 1 | 2 | 3 | 4 | 5;
  gap?: number;
  className?: string;
}

export function KPICardGrid({ cards, columns = 4, gap = 4, className }: KPICardGridProps) {
  const columnClasses = {
    1: 'grid-cols-1',
    2: 'grid-cols-1 sm:grid-cols-2',
    3: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
    4: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4',
    5: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5',
  };

  const gapClasses = {
    2: 'gap-2',
    3: 'gap-3',
    4: 'gap-4',
    5: 'gap-5',
    6: 'gap-6',
  };

  return (
    <div
      className={cn(
        'grid',
        columnClasses[columns],
        gapClasses[gap as keyof typeof gapClasses] || 'gap-4',
        className
      )}
      role="list"
      aria-label="Key performance indicators"
    >
      {cards.map((card, index) => (
        <KPICard key={index} {...card} />
      ))}
    </div>
  );
}