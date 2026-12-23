import * as React from 'react';
import { cn } from '@/lib/utils';

export interface ProgressProps extends React.HTMLAttributes<HTMLDivElement> {
  value: number;
  max?: number;
  min?: number;
  showLabel?: boolean;
  label?: string;
  variant?: 'default' | 'success' | 'warning' | 'danger' | 'info';
  size?: 'sm' | 'md' | 'lg';
  striped?: boolean;
  animated?: boolean;
  className?: string;
}

const variantStyles = {
  default: 'bg-[#E03616]',
  success: 'bg-[#047857]',
  warning: 'bg-[#B45309]',
  danger: 'bg-[#B91C1C]',
  info: 'bg-[#1D4ED8]',
};

const sizeStyles = {
  sm: 'h-1.5',
  md: 'h-2.5',
  lg: 'h-4',
};

export function Progress({
  className,
  value,
  max = 100,
  min = 0,
  showLabel = false,
  label,
  variant = 'default',
  size = 'md',
  striped = false,
  animated = false,
  ...props
}: ProgressProps) {
  const percentage = Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100));

  return (
    <div
      className={cn('w-full', className)}
      {...props}
    >
      {(showLabel || label) && (
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-xs font-medium text-[#334155]">
            {label || `${Math.round(percentage)}%`}
          </span>
          {showLabel && (
            <span className="text-xs text-[#64748B] font-mono tabular-nums">
              {Math.round(percentage)}%
            </span>
          )}
        </div>
      )}
      <div
        className={cn(
          'w-full bg-[#E8EEF5] rounded-full overflow-hidden',
          sizeStyles[size]
        )}
        role="progressbar"
        aria-valuenow={Math.round(percentage)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label}
      >
        <div
          className={cn(
            'h-full rounded-full transition-all duration-300 ease-out',
            variantStyles[variant],
            striped && 'bg-gradient-to-r from-transparent via-white/20 to-transparent bg-[length:20px_100%]',
            animated && 'animate-[progress-stripe_1s_linear_infinite]'
          )}
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
}

export interface CircularProgressProps extends React.HTMLAttributes<HTMLDivElement> {
  value: number;
  max?: number;
  min?: number;
  size?: number;
  strokeWidth?: number;
  showLabel?: boolean;
  label?: string;
  variant?: 'default' | 'success' | 'warning' | 'danger' | 'info';
  className?: string;
}

const circularVariantStyles = {
  default: 'text-[#E03616]',
  success: 'text-[#047857]',
  warning: 'text-[#B45309]',
  danger: 'text-[#B91C1C]',
  info: 'text-[#1D4ED8]',
};

export function CircularProgress({
  className,
  value,
  max = 100,
  min = 0,
  size = 48,
  strokeWidth = 4,
  showLabel = true,
  label,
  variant = 'default',
  ...props
}: CircularProgressProps) {
  const percentage = Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - percentage / 100);

  return (
    <div
      className={cn('inline-flex flex-col items-center', className)}
      style={{ width: size, height: size }}
      {...props}
    >
      <svg
        className="transform -rotate-90"
        width={size}
        height={size}
        aria-hidden="true"
      >
        <circle
          className="text-[#E8EEF5]"
          strokeWidth={strokeWidth}
          stroke="currentColor"
          fill="transparent"
          r={radius}
          cx={size / 2}
          cy={size / 2}
        />
        <circle
          className={cn(
            'transition-all duration-500 ease-out',
            circularVariantStyles[variant]
          )}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          stroke="currentColor"
          fill="transparent"
          r={radius}
          cx={size / 2}
          cy={size / 2}
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
        />
      </svg>
      {showLabel && (
        <div className="absolute inset-0 flex items-center justify-center">
          <span className={cn('font-bold font-mono tabular-nums', size > 60 ? 'text-lg' : 'text-sm')}>
            {label || `${Math.round(percentage)}%`}
          </span>
        </div>
      )}
    </div>
  );
}

export interface StepProgressProps {
  steps: Array<{
    label: string;
    description?: string;
    status: 'pending' | 'current' | 'completed' | 'error';
  }>;
  className?: string;
  vertical?: boolean;
}

export function StepProgress({ steps, className, vertical = true }: StepProgressProps) {
  return (
    <div className={cn('flex', vertical ? 'flex-col' : 'flex-row', className)}>
      {steps.map((step, index) => (
        <div key={index} className={cn('flex', vertical ? 'flex-col gap-2' : 'flex-row items-center gap-4')}>
          <div className={cn('flex items-center gap-3', vertical ? '' : 'flex-shrink-0')}>
            <div className="relative flex-shrink-0">
              <div
                className={cn(
                  'flex items-center justify-center w-6 h-6 rounded-full border-2 transition-all',
                  step.status === 'completed'
                    ? 'bg-[#047857] border-[#047857] text-white'
                    : step.status === 'current'
                    ? 'bg-[#E03616] border-[#E03616] text-white'
                    : step.status === 'error'
                    ? 'bg-[#B91C1C] border-[#B91C1C] text-white'
                    : 'bg-white border-[#D8E2EC] text-[#94A3B8]'
                )}
              >
                {step.status === 'completed' && (
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                  </svg>
                )}
                {step.status === 'current' && (
                  <span className="text-[10px] font-bold">•</span>
                )}
                {step.status === 'error' && (
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                )}
                {step.status === 'pending' && (
                  <span className="w-2 h-2 rounded-full bg-current" />
                )}
              </div>
              {vertical && index < steps.length - 1 && (
                <div
                  className="absolute left-2 top-6 bottom-0 w-0.5"
                  style={{
                    background:
                      step.status === 'completed'
                        ? '#047857'
                        : '#D8E2EC',
                  }}
                  aria-hidden="true"
                />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <p className={cn('font-medium text-sm', step.status === 'current' ? 'text-[#E03616]' : 'text-[#0F172A]')}>
                {step.label}
              </p>
              {step.description && (
                <p className="text-xs text-[#64748B] mt-0.5">{step.description}</p>
              )}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}