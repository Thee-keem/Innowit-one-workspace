import * as React from 'react';
import { cn } from '@/lib/utils';

export interface SkeletonProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'text' | 'circular' | 'rectangular';
  width?: string | number;
  height?: string | number;
  lines?: number;
  animation?: 'pulse' | 'wave' | 'none';
}

export function Skeleton({
  className,
  variant = 'text',
  width,
  height,
  lines = 1,
  animation = 'wave',
  ...props
}: SkeletonProps) {
  const baseStyles = cn(
    'bg-[#E8EEF5] rounded',
    animation === 'pulse' && 'animate-pulse',
    animation === 'wave' && 'animate-[shimmer_1.5s_infinite]',
    className
  );

  if (variant === 'circular') {
    return (
      <div
        className={cn(baseStyles, 'rounded-full')}
        style={{
          width: width || '1rem',
          height: height || '1rem',
        }}
        {...props}
      />
    );
  }

  if (variant === 'rectangular') {
    return (
      <div
        className={cn(baseStyles, 'rounded-md')}
        style={{
          width: width || '100%',
          height: height || '1rem',
        }}
        {...props}
      />
    );
  }

  // Text variant - multiple lines
  return (
    <div className={cn('space-y-2', className)} {...props}>
      {Array.from({ length: lines }).map((_, i) => (
        <div
          key={i}
          className={cn(baseStyles, 'h-4 rounded')}
          style={{
            width: i === lines - 1 && width ? width : '100%',
            height: height || '0.875rem',
          }}
        />
      ))}
    </div>
  );
}

export interface SkeletonCardProps {
  showHeader?: boolean;
  showAvatar?: boolean;
  lines?: number;
  className?: string;
}

export function SkeletonCard({ showHeader = true, showAvatar = false, lines = 3, className }: SkeletonCardProps) {
  return (
    <div className={cn('rounded-xl border border-[#D8E2EC] bg-white p-6 space-y-4', className)}>
      {(showHeader || showAvatar) && (
        <div className="flex items-start gap-4">
          {showAvatar && <Skeleton variant="circular" width="3rem" height="3rem" />}
          {showHeader && (
            <div className="flex-1 space-y-2">
              <Skeleton variant="text" width="40%" />
              <Skeleton variant="text" width="60%" />
            </div>
          )}
        </div>
      )}
      <div className="space-y-3">
        {Array.from({ length: lines }).map((_, i) => (
          <Skeleton key={i} variant="text" width={i === lines - 1 ? '60%' : '100%'} />
        ))}
      </div>
    </div>
  );
}

export interface SkeletonTableProps {
  columns?: number;
  rows?: number;
  className?: string;
}

export function SkeletonTable({ columns = 4, rows = 5, className }: SkeletonTableProps) {
  return (
    <div className={cn('rounded-xl border border-[#D8E2EC] bg-white overflow-hidden', className)}>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse">
          <thead>
            <tr className="bg-[#F8FAFC] border-b border-[#D8E2EC]">
              {Array.from({ length: columns }).map((_, i) => (
                <th key={i} className="px-4 py-3 text-left">
                  <Skeleton variant="text" width="80%" height="0.75rem" />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: rows }).map((_, rowIndex) => (
              <tr key={rowIndex} className="border-b border-[#E8EEF5] last:border-b-0">
                {Array.from({ length: columns }).map((_, colIndex) => (
                  <td key={colIndex} className="px-4 py-3">
                    <Skeleton variant="text" width="90%" height="0.875rem" />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}