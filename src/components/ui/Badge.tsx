import * as React from 'react';
import { cn } from '@/lib/utils';

export type BadgeVariant =
  | 'bloodOrange'
  | 'slateBlue'
  | 'frost'
  | 'neutral'
  | 'success'
  | 'danger'
  | 'warning'
  | 'sandbox'
  | 'teal';

export interface BadgeProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: BadgeVariant;
}

const variantStyles: Record<BadgeVariant, string> = {
  bloodOrange: 'bg-[#E03616]/[0.08] text-[#C42B0F] ring-1 ring-inset ring-[#E03616]/20',
  slateBlue: 'bg-[#1B2436] text-slate-100 ring-1 ring-inset ring-[#28354D]',
  frost: 'bg-[#F1F5F9] text-[#334155] ring-1 ring-inset ring-[#E2E8F0]',
  neutral: 'bg-slate-50 text-slate-600 ring-1 ring-inset ring-slate-200/80',
  success: 'bg-emerald-50/90 text-emerald-700 ring-1 ring-inset ring-emerald-600/20',
  danger: 'bg-rose-50/90 text-rose-700 ring-1 ring-inset ring-rose-600/20',
  warning: 'bg-amber-50/90 text-amber-800 ring-1 ring-inset ring-amber-600/20',
  sandbox: 'bg-[#1B2436] text-slate-100 ring-1 ring-inset ring-[#28354D]',
  teal: 'bg-teal-50/90 text-teal-700 ring-1 ring-inset ring-teal-600/20',
};

export function Badge({ className, variant = 'frost', ...props }: BadgeProps) {
  return (
    <div
      className={cn(
        'inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium tracking-[0.01em] transition-colors whitespace-nowrap shrink-0',
        variantStyles[variant] || variantStyles.frost,
        className
      )}
      {...props}
    />
  );
}
