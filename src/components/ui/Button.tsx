import * as React from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'destructive'
  | 'outline'
  | 'ghost'
  | 'brandOrange';

export type ButtonSize = 'sm' | 'md' | 'lg' | 'icon';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
  isSelected?: boolean;
}

const variantStyles: Record<ButtonVariant, string> = {
  primary:
    'bg-[#E03616] text-white font-semibold border border-[#C92F12]/40 shadow-[0_1px_2px_rgba(224,54,22,0.28),inset_0_1px_0_rgba(255,255,255,0.16)] hover:bg-[#C92E11] hover:shadow-[0_4px_12px_-2px_rgba(224,54,22,0.34),inset_0_1px_0_rgba(255,255,255,0.14)] active:bg-[#B8280E] active:shadow-[0_1px_2px_rgba(184,40,14,0.28)]',
  secondary:
    'bg-[#1B2436] text-white font-medium border border-[#24324B] shadow-[0_1px_2px_rgba(15,23,42,0.2),inset_0_1px_0_rgba(255,255,255,0.08)] hover:bg-[#24324B] hover:border-[#2F405F] hover:shadow-[0_4px_12px_-2px_rgba(15,23,42,0.26),inset_0_1px_0_rgba(255,255,255,0.08)] active:bg-[#141D2E]',
  destructive:
    'bg-[#B91C1C] text-white font-semibold border border-[#991B1B]/40 shadow-[0_1px_2px_rgba(185,28,28,0.26),inset_0_1px_0_rgba(255,255,255,0.14)] hover:bg-[#9F1717] hover:shadow-[0_4px_12px_-2px_rgba(185,28,28,0.32)] active:bg-[#8B1313]',
  outline:
    'border border-[#D8E2EC] bg-white text-[#1E293B] font-medium shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:bg-[#F8FAFC] hover:border-[#BAC9D9] hover:text-[#0F172A] hover:shadow-[0_2px_6px_-2px_rgba(15,23,42,0.07)] active:bg-[#EDF2F7] active:border-[#A8BACE]',
  ghost:
    'bg-transparent border border-transparent text-[#475569] font-medium hover:bg-[#EDF2F7] hover:text-[#0F172A] active:bg-[#E2E8F0]',
  brandOrange:
    'bg-[#E03616] text-white font-semibold border border-[#C92F12]/40 shadow-[0_1px_2px_rgba(224,54,22,0.28),inset_0_1px_0_rgba(255,255,255,0.16)] hover:bg-[#C92E11] hover:shadow-[0_4px_12px_-2px_rgba(224,54,22,0.34),inset_0_1px_0_rgba(255,255,255,0.14)] active:bg-[#B8280E] active:shadow-[0_1px_2px_rgba(184,40,14,0.28)]',
};

const selectedStyles: Record<ButtonVariant, string> = {
  primary: 'ring-2 ring-[#E03616]/30 ring-offset-1 bg-[#C92E11]',
  secondary: 'ring-2 ring-[#1B2436]/25 ring-offset-1 bg-[#141D2E]',
  destructive: 'ring-2 ring-[#B91C1C]/30 ring-offset-1 bg-[#9F1717]',
  outline: 'bg-[#1B2436] text-white border-[#1B2436] hover:bg-[#24324B] hover:text-white hover:border-[#24324B]',
  ghost: 'bg-[#1B2436]/[0.08] text-[#0F172A] border-[#D8E2EC] font-semibold',
  brandOrange: 'ring-2 ring-[#E03616]/30 ring-offset-1 bg-[#C92E11]',
};

const sizeStyles: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-xs gap-1.5',
  md: 'h-9 px-4 text-[13px] gap-1.5',
  lg: 'h-11 px-6 text-sm gap-2',
  icon: 'h-9 w-9 p-0 flex items-center justify-center',
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = 'primary',
      size = 'md',
      isLoading = false,
      isSelected = false,
      children,
      disabled,
      ...props
    },
    ref
  ) => {
    return (
      <button
        ref={ref}
        disabled={disabled || isLoading}
        aria-pressed={isSelected || props['aria-pressed']}
        data-selected={isSelected ? 'true' : undefined}
        className={cn(
          'inline-flex items-center justify-center rounded-lg transition-[background-color,border-color,color,box-shadow,transform,opacity] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E03616] focus-visible:ring-offset-1 disabled:pointer-events-none disabled:opacity-45 hover:-translate-y-[0.5px] active:translate-y-0 active:scale-[0.98] disabled:hover:translate-y-0 cursor-pointer whitespace-nowrap shrink-0 select-none',
          variantStyles[variant],
          isSelected && selectedStyles[variant],
          sizeStyles[size],
          className
        )}
        {...props}
      >
        {isLoading && <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" aria-hidden="true" />}
        {children}
      </button>
    );
  }
);
Button.displayName = 'Button';
