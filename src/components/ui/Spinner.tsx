import * as React from 'react';
import { cn } from '@/lib/utils';

export interface SpinnerProps extends React.HTMLAttributes<HTMLDivElement> {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  color?: 'primary' | 'white' | 'current';
  thickness?: number;
}

const sizeStyles = {
  sm: 'h-4 w-4',
  md: 'h-6 w-6',
  lg: 'h-8 w-8',
  xl: 'h-12 w-12',
};

const colorStyles = {
  primary: 'border-[#E03616] border-t-transparent',
  white: 'border-white border-t-transparent',
  current: 'border-current border-t-transparent',
};

export function Spinner({
  className,
  size = 'md',
  color = 'primary',
  thickness = 2,
  ...props
}: SpinnerProps) {
  return (
    <div
      className={cn(
        'inline-block rounded-full animate-spin',
        sizeStyles[size],
        colorStyles[color],
        className
      )}
      style={{ borderWidth: thickness }}
      role="status"
      aria-label="Loading"
      {...props}
    >
      <span className="sr-only">Loading...</span>
    </div>
  );
}

export interface SpinnerOverlayProps {
  isVisible: boolean;
  message?: string;
  size?: 'sm' | 'md' | 'lg';
  fullScreen?: boolean;
}

export function SpinnerOverlay({ isVisible, message, size = 'md', fullScreen = false }: SpinnerOverlayProps) {
  if (!isVisible) return null;

  return (
    <div
      className={cn(
        'fixed inset-0 z-[600] flex items-center justify-center bg-white/80 backdrop-blur-sm',
        fullScreen ? '' : 'relative'
      )}
      role="status"
      aria-live="polite"
      aria-label={message || 'Loading'}
    >
      <div className="flex flex-col items-center gap-3 p-6 bg-white rounded-xl shadow-lg border border-[#D8E2EC]">
        <Spinner size={size} />
        {message && <p className="text-sm text-[#64748B] text-center">{message}</p>}
      </div>
    </div>
  );
}