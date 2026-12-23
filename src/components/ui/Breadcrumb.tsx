import * as React from 'react';
import { ChevronRight, Home } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface BreadcrumbItem {
  label: string;
  href?: string;
  current?: boolean;
  icon?: React.ReactNode;
  onClick?: () => void;
}

export interface BreadcrumbProps {
  items: BreadcrumbItem[];
  separator?: React.ReactNode;
  className?: string;
  maxItems?: number;
  onNavigate?: (href: string) => void;
}

export function Breadcrumb({
  items,
  separator = <ChevronRight size={14} className="text-[#94A3B8]" />,
  className,
  maxItems = 5,
  onNavigate,
}: BreadcrumbProps) {
  // Collapse items if more than maxItems
  const visibleItems = items.length > maxItems
    ? [
        items[0],
        { label: '...', href: undefined, current: false },
        ...items.slice(-(maxItems - 2)),
      ]
    : items;

  const handleClick = (item: BreadcrumbItem) => {
    if (item.href && onNavigate) {
      onNavigate(item.href);
    } else if (item.onClick) {
      item.onClick();
    }
  };

  return (
    <nav
      aria-label="Breadcrumb"
      className={cn('flex flex-wrap items-center gap-1.5 text-sm', className)}
    >
      <ol className="flex items-center gap-1.5 flex-wrap" role="list">
        {visibleItems.map((item, index) => (
          <li key={`${item.label}-${index}`} className="flex items-center gap-1.5">
            {index > 0 && (
              <span className="flex-shrink-0 text-[#94A3B8]" aria-hidden="true">
                {separator}
              </span>
            )}
            {item.current || (!item.href && !item.onClick && index === visibleItems.length - 1) ? (
              <span
                className={cn(
                  'font-medium text-[#0F172A]',
                  item.icon ? 'flex items-center gap-1.5' : ''
                )}
                aria-current={item.current ? 'page' : index === visibleItems.length - 1 ? 'page' : undefined}
              >
                {item.icon && <span aria-hidden="true">{item.icon}</span>}
                {item.label}
              </span>
            ) : (
              <button
                onClick={() => handleClick(item)}
                className={cn(
                  'text-[#64748B] hover:text-[#0F172A] transition-colors',
                  'flex items-center gap-1.5',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E03616] rounded px-1 py-0.5'
                )}
                aria-current={item.current ? 'page' : undefined}
              >
                {item.icon && <span aria-hidden="true">{item.icon}</span>}
                {item.label}
              </button>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export interface BreadcrumbWithHomeProps extends Omit<BreadcrumbProps, 'items'> {
  items: BreadcrumbItem[];
  homeHref?: string;
  homeLabel?: string;
}

export function BreadcrumbWithHome({
  items,
  homeHref = '/',
  homeLabel = 'Home',
  ...props
}: BreadcrumbWithHomeProps) {
  return (
    <Breadcrumb
      items={[
        { label: homeLabel, href: homeHref, icon: <Home size={14} /> },
        ...items,
      ]}
      {...props}
    />
  );
}