import * as React from 'react';
import { cn } from '@/lib/utils';
import { Portal } from './Portal';

export interface DropdownItem {
  id: string;
  label: string;
  icon?: React.ReactNode;
  disabled?: boolean;
  danger?: boolean;
  divider?: boolean;
  shortcut?: string;
}

export interface DropdownProps {
  trigger: React.ReactElement;
  items: DropdownItem[];
  onSelect: (itemId: string) => void;
  align?: 'left' | 'right';
  className?: string;
  closeOnSelect?: boolean;
}

export function Dropdown({
  trigger,
  items,
  onSelect,
  align = 'left',
  className,
  closeOnSelect = true,
}: DropdownProps) {
  const [isOpen, setIsOpen] = React.useState(false);
  const [coords, setCoords] = React.useState<{ top: number; left: number } | null>(null);
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const dropdownRef = React.useRef<HTMLDivElement>(null);

  const updatePosition = React.useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const menuWidth = dropdownRef.current?.offsetWidth || 220;
    const menuHeight = dropdownRef.current?.offsetHeight || 200;
    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;

    let left = align === 'right' ? rect.right - menuWidth : rect.left;
    left = Math.max(8, Math.min(left, viewportW - menuWidth - 8));

    let top = rect.bottom + 6;
    if (top + menuHeight > viewportH - 8 && rect.top - menuHeight - 6 >= 8) {
      top = rect.top - menuHeight - 6;
    }
    setCoords({ top, left });
  }, [align]);

  React.useLayoutEffect(() => {
    if (!isOpen) return;
    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [isOpen, updatePosition]);

  React.useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        triggerRef.current &&
        !triggerRef.current.contains(event.target as Node) &&
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  React.useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!isOpen) return;

      if (event.key === 'Escape') {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  const handleItemClick = (item: DropdownItem) => {
    if (item.disabled || item.divider) return;
    onSelect(item.id);
    if (closeOnSelect) {
      setIsOpen(false);
    }
  };

  const handleTriggerClick = () => {
    setIsOpen(!isOpen);
  };

  const handleTriggerKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Enter' || event.key === ' ' || event.key === 'ArrowDown') {
      event.preventDefault();
      setIsOpen(true);
    } else if (event.key === 'Escape') {
      setIsOpen(false);
    }
  };

  // Wrap trigger in a button if it's not already a button
  const renderTrigger = () => {
    if (!React.isValidElement(trigger)) return trigger;

    const triggerElement = trigger as React.ReactElement<any>;
    const triggerProps = triggerElement.props;

    return React.cloneElement(trigger, {
      ...triggerProps,
      ref: triggerRef,
      onClick: (e: React.MouseEvent) => {
        triggerProps.onClick?.(e);
        handleTriggerClick();
      },
      onKeyDown: (e: React.KeyboardEvent) => {
        triggerProps.onKeyDown?.(e);
        handleTriggerKeyDown(e);
      },
      'aria-expanded': isOpen,
      'aria-haspopup': 'menu',
    });
  };

  if (!isOpen) return renderTrigger();

  return (
    <>
      {renderTrigger()}
      <Portal>
        <div
          ref={dropdownRef}
          style={coords ? { top: coords.top, left: coords.left } : { top: -9999, left: -9999 }}
          className={cn(
            'fixed z-[600] min-w-[180px] max-w-[280px] rounded-lg border border-[#D8E2EC] bg-white shadow-lg',
            'animate-in fade-in-0 zoom-in-95 duration-100',
            className
          )}
          role="menu"
          tabIndex={-1}
        >
          {items.map((item, index) => {
            if (item.divider) {
              return (
                <div
                  key={item.id || `divider-${index}`}
                  className="h-px bg-[#D8E2EC] my-1"
                  role="separator"
                  aria-orientation="horizontal"
                />
              );
            }

            return (
              <button
                key={item.id}
                onClick={() => handleItemClick(item)}
                disabled={item.disabled}
                className={cn(
                  'flex w-full items-center gap-3 px-3 py-2 text-sm transition-colors',
                  'focus:outline-none focus:bg-[#F0F4F8]',
                  'disabled:opacity-40 disabled:cursor-not-allowed',
                  item.danger ? 'text-[#B91C1C] hover:bg-[#FEF2F2]' : 'text-[#334155] hover:bg-[#F0F4F8]'
                )}
                role="menuitem"
                tabIndex={-1}
                aria-disabled={item.disabled}
              >
                {item.icon && <span className="shrink-0 h-4 w-4" aria-hidden="true">{item.icon}</span>}
                <span className="flex-1 truncate">{item.label}</span>
                {item.shortcut && (
                  <kbd className="hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-mono text-[#64748B] bg-[#F0F4F8] rounded border border-[#D8E2EC]">
                    {item.shortcut}
                  </kbd>
                )}
              </button>
            );
          })}
        </div>
      </Portal>
    </>
  );
}

export interface DropdownMenuProps {
  trigger: React.ReactElement;
  items: DropdownItem[];
  onSelect: (itemId: string) => void;
  align?: 'left' | 'right';
  className?: string;
}

export function DropdownMenu({
  trigger,
  items,
  onSelect,
  align = 'left',
  className,
}: DropdownMenuProps) {
  return (
    <Dropdown
      trigger={trigger}
      items={items}
      onSelect={onSelect}
      align={align}
      className={className}
    />
  );
}