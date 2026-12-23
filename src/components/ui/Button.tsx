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
}

const variantStyles: Record<ButtonVariant, string> = {
  primary:
    'bg-[#E03616] text-white font-semibold hover:bg-[#C42B0F] shadow-[0_1px_2px_rgba(224,54,22,0.28)]',
  secondary:
    'bg-[#1B2436] text-white font-medium hover:bg-[#243048] shadow-[0_1px_2px_rgba(15,23,42,0.18)]',
  destructive:
    'bg-[#B91C1C] text-white font-semibold hover:bg-[#991B1B] shadow-[0_1px_2px_rgba(185,28,28,0.25)]',
  outline:
    'border border-[#D8E2EC] bg-white text-[#1E293B] font-medium hover:bg-[#F8FAFC] hover:border-[#C2D0DE] shadow-[0_1px_2px_rgba(15,23,42,0.03)]',
  ghost:
    'bg-transparent text-[#475569] font-medium hover:bg-[#EDF2F7] hover:text-[#0F172A]',
  brandOrange:
    'bg-[#E03616] text-white font-semibold hover:bg-[#C42B0F] shadow-[0_1px_2px_rgba(224,54,22,0.28)]',
};

const sizeStyles: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-xs gap-1.5',
  md: 'h-9 px-4 text-[13px] gap-1.5',
  lg: 'h-11 px-6 text-sm gap-2',
  icon: 'h-9 w-9 p-0 flex items-center justify-center',
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', isLoading = false, children, disabled, ...props }, ref) => {
    return (
      <button
        ref={ref}
        disabled={disabled || isLoading}
        className={cn(
          'inline-flex items-center justify-center rounded-lg transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E03616] focus-visible:ring-offset-1 disabled:pointer-events-none disabled:opacity-45 active:scale-[0.98] cursor-pointer whitespace-nowrap shrink-0',
          variantStyles[variant],
          sizeStyles[size],
          className
        )}
        {...props}
      >
        {isLoading && <Loader2 className="h-4 w-4 animate-spin shrink-0" />}
        {children}
      </button>
    );
  }
);
Button.displayName = 'Button';
