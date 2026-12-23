import * as React from 'react';
import { cn } from '@/lib/utils';

export interface TabItem {
  id: string;
  label: string;
  icon?: React.ReactNode;
  disabled?: boolean;
  badge?: string | number;
  badgeVariant?: 'default' | 'primary' | 'success' | 'warning' | 'danger';
}

export interface TabsProps {
  tabs: TabItem[];
  activeTab: string;
  onChange: (tabId: string) => void;
  variant?: 'default' | 'pills' | 'underline';
  fullWidth?: boolean;
  className?: string;
}

const badgeVariantStyles = {
  default: 'bg-[#F0F4F8] text-[#334155]',
  primary: 'bg-[#E03616]/10 text-[#E03616]',
  success: 'bg-[#ECFDF5] text-[#047857]',
  warning: 'bg-[#FFFAEB] text-[#B45309]',
  danger: 'bg-[#FEF2F2] text-[#B91C1C]',
};

export function Tabs({
  tabs,
  activeTab,
  onChange,
  variant = 'default',
  fullWidth = false,
  className,
}: TabsProps) {
  const variantStyles = {
    default: 'border-b border-[#D8E2EC]',
    pills: 'bg-[#F0F4F8] rounded-lg p-1',
    underline: 'border-b border-transparent',
  };

  const tabStyles = {
    default: (isActive: boolean) =>
      cn(
        'relative px-4 py-3 text-sm font-semibold transition-colors',
        'rounded-t-lg',
        isActive
          ? 'text-[#E03616] border-b-2 border-[#E03616]'
          : 'text-[#64748B] hover:text-[#334155] border-b-2 border-transparent',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E03616] focus-visible:ring-offset-2'
      ),
    pills: (isActive: boolean) =>
      cn(
        'px-4 py-2 text-sm font-semibold rounded-md transition-all',
        isActive
          ? 'bg-white text-[#E03616] shadow-sm'
          : 'text-[#64748B] hover:text-[#334155] hover:bg-[#E8EEF5]',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E03616]'
      ),
    underline: (isActive: boolean) =>
      cn(
        'relative px-4 py-3 text-sm font-semibold transition-colors',
        'border-b-2',
        isActive
          ? 'text-[#E03616] border-[#E03616]'
          : 'text-[#64748B] hover:text-[#334155] border-transparent',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E03616] focus-visible:ring-offset-2'
      ),
  };

  return (
    <div
      role="tablist"
      aria-orientation="horizontal"
      className={cn(
        'flex gap-1 overflow-x-auto max-w-full',
        variantStyles[variant],
        fullWidth && 'w-full',
        className
      )}
    >
      {tabs.map((tab) => (
        <button
          key={tab.id}
          role="tab"
          id={`tab-${tab.id}`}
          aria-selected={activeTab === tab.id}
          aria-controls={`panel-${tab.id}`}
          tabIndex={activeTab === tab.id ? 0 : -1}
          onClick={() => !tab.disabled && onChange(tab.id)}
          disabled={tab.disabled}
          className={cn(
            'flex items-center gap-2 whitespace-nowrap',
            tabStyles[variant](activeTab === tab.id),
            tab.disabled && 'opacity-40 cursor-not-allowed pointer-events-none',
            fullWidth && 'flex-1 justify-center'
          )}
        >
          {tab.icon && <span className="shrink-0" aria-hidden="true">{tab.icon}</span>}
          <span>{tab.label}</span>
          {tab.badge !== undefined && (
            <span
              className={cn(
                'inline-flex items-center justify-center px-1.5 h-5 text-[10px] font-bold rounded-full',
                badgeVariantStyles[tab.badgeVariant || 'default']
              )}
              aria-label={`${tab.badge} items`}
            >
              {tab.badge}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

export interface TabPanelProps {
  id: string;
  activeTab: string;
  children: React.ReactNode;
  className?: string;
}

export function TabPanel({ id, activeTab, children, className }: TabPanelProps) {
  const isActive = activeTab === id;

  if (!isActive) return null;

  return (
    <div
      role="tabpanel"
      id={`panel-${id}`}
      aria-labelledby={`tab-${id}`}
      className={cn('animate-in fade-in duration-150', className)}
      tabIndex={0}
    >
      {children}
    </div>
  );
}