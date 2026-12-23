import * as React from 'react';
import { X, AlertCircle, CheckCircle, Info, AlertTriangle } from 'lucide-react';
import { cn } from '@/lib/utils';

export type AlertVariant = 'info' | 'success' | 'warning' | 'danger';

export interface AlertProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: AlertVariant;
  title?: string;
  description?: string;
  dismissible?: boolean;
  onDismiss?: () => void;
  icon?: React.ReactNode;
  action?: React.ReactNode;
}

const variantStyles = {
  info: 'bg-[#EFF6FF] border-[#DBEAFE] text-[#1D4ED8]',
  success: 'bg-[#ECFDF5] border-[#D1FAE5] text-[#047857]',
  warning: 'bg-[#FFFAEB] border-[#FEF3C7] text-[#B45309]',
  danger: 'bg-[#FEF2F2] border-[#FEE2E2] text-[#B91C1C]',
};

const variantIcons = {
  info: Info,
  success: CheckCircle,
  warning: AlertTriangle,
  danger: AlertCircle,
};

export function Alert({
  className,
  variant = 'info',
  title,
  description,
  dismissible = false,
  onDismiss,
  icon,
  action,
  children,
  role = 'alert',
  ...props
}: AlertProps) {
  const Icon = variantIcons[variant];

  return (
    <div
      role={role}
      className={cn(
        'flex gap-3 rounded-lg border p-4',
        variantStyles[variant],
        className
      )}
      {...props}
    >
      <div className="flex-shrink-0 mt-0.5" aria-hidden="true">
        {icon || <Icon size={20} />}
      </div>

      <div className="flex-1 min-w-0">
        {title && (
          <h4 className="font-semibold text-sm">{title}</h4>
        )}
        {(description || children) && (
          <div className={cn('text-sm', title && 'mt-1')}>
            {description}
            {children}
          </div>
        )}
        {action && (
          <div className="mt-3">{action}</div>
        )}
      </div>

      {dismissible && (
        <button
          onClick={onDismiss}
          className="flex-shrink-0 p-1 rounded hover:bg-black/5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current"
          aria-label="Dismiss alert"
        >
          <X size={16} />
        </button>
      )}
    </div>
  );
}