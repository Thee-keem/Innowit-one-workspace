import * as React from 'react';
import { cn } from '@/lib/utils';

export type BadgeVariant =
  | 'default'
  | 'primary'
  | 'secondary'
  | 'success'
  | 'warning'
  | 'danger'
  | 'info'
  | 'outline'
  | 'sandbox'
  // Legacy variants for backward compatibility
  | 'bloodOrange'
  | 'slateBlue'
  | 'frost'
  | 'neutral'
  | 'teal';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  size?: 'sm' | 'md';
  dot?: boolean;
  dotColor?: string;
}

const variantStyles: Record<BadgeVariant, string> = {
  // New design system variants
  default: 'bg-[#F0F4F8] text-[#334155] border border-[#D8E2EC]',
  primary: 'bg-[#E03616]/10 text-[#E03616] border border-[#E03616]/30',
  secondary: 'bg-[#1B2436] text-white border border-[#2D3A52]',
  success: 'bg-[#ECFDF5] text-[#047857] border border-[#D1FAE5]',
  warning: 'bg-[#FFFAEB] text-[#B45309] border border-[#FEF3C7]',
  danger: 'bg-[#FEF2F2] text-[#B91C1C] border border-[#FEE2E2]',
  info: 'bg-[#EFF6FF] text-[#1D4ED8] border border-[#DBEAFE]',
  outline: 'bg-transparent text-[#475569] border border-[#D8E2EC]',
  sandbox: 'bg-[#1B2436] text-[#94A3B8] border border-[#2D3A52]',

  // Legacy variants (mapped to new design system)
  bloodOrange: 'bg-[#E03616]/10 text-[#E03616] border border-[#E03616]/30',
  slateBlue: 'bg-[#1B2436] text-white border border-[#2D3A52]',
  frost: 'bg-[#E8EEF5] text-[#334155] border border-[#D8E2EC]',
  neutral: 'bg-[#F5F5F5] text-[#525252] border border-[#E5E5E5]',
  teal: 'bg-[#ECFDF5] text-[#047857] border border-[#D1FAE5]',
};

const sizeStyles = {
  sm: 'h-5 px-2 text-[10px] gap-1',
  md: 'h-6 px-2.5 text-[11px] gap-1.5',
};

export function Badge({
  className,
  variant = 'default',
  size = 'md',
  dot,
  dotColor,
  children,
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center font-semibold tracking-wider uppercase transition-colors whitespace-nowrap',
        'border',
        variantStyles[variant],
        sizeStyles[size],
        className
      )}
      {...props}
    >
      {dot && (
        <span
          className="h-1.5 w-1.5 rounded-full shrink-0"
          style={{ backgroundColor: dotColor || 'currentColor' }}
          aria-hidden="true"
        />
      )}
      {children}
    </span>
  );
}