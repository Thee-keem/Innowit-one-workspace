import * as React from 'react';
import { cn } from '@/lib/utils';
import { Portal } from './Portal';

export interface TooltipProps {
  content: React.ReactNode;
  children: React.ReactElement;
  position?: 'top' | 'bottom' | 'left' | 'right';
  delay?: number;
  className?: string;
}

export function Tooltip({
  content,
  children,
  position = 'top',
  delay = 200,
  className,
}: TooltipProps) {
  const [isVisible, setIsVisible] = React.useState(false);
  const [timeoutId, setTimeoutId] = React.useState<ReturnType<typeof setTimeout> | null>(null);
  const tooltipRef = React.useRef<HTMLDivElement>(null);

  const showTooltip = () => {
    if (timeoutId) clearTimeout(timeoutId);
    const id = setTimeout(() => setIsVisible(true), delay);
    setTimeoutId(id);
  };

  const hideTooltip = () => {
    if (timeoutId) clearTimeout(timeoutId);
    setIsVisible(false);
  };

  const positionStyles = {
    top: 'bottom-full left-1/2 -translate-x-1/2 mb-2',
    bottom: 'top-full left-1/2 -translate-x-1/2 mt-2',
    left: 'right-full top-1/2 -translate-y-1/2 mr-2',
    right: 'left-full top-1/2 -translate-y-1/2 ml-2',
  };

  const arrowStyles = {
    top: 'top-full left-1/2 -translate-x-1/2 border-t-[#1E293B]',
    bottom: 'bottom-full left-1/2 -translate-x-1/2 border-b-[#1E293B]',
    left: 'left-full top-1/2 -translate-y-1/2 border-l-[#1E293B]',
    right: 'right-full top-1/2 -translate-y-1/2 border-r-[#1E293B]',
  };

  const handleMouseEnter = () => showTooltip();
  const handleMouseLeave = () => hideTooltip();
  const handleFocus = () => showTooltip();
  const handleBlur = () => hideTooltip();

  const renderChild = () => {
    if (!React.isValidElement(children)) return children;

    const childElement = children as React.ReactElement<any>;
    const childProps = childElement.props;

    return React.cloneElement(children, {
      ...childProps,
      onMouseEnter: (e: React.MouseEvent) => {
        childProps.onMouseEnter?.(e);
        handleMouseEnter();
      },
      onMouseLeave: (e: React.MouseEvent) => {
        childProps.onMouseLeave?.(e);
        handleMouseLeave();
      },
      onFocus: (e: React.FocusEvent) => {
        childProps.onFocus?.(e);
        handleFocus();
      },
      onBlur: (e: React.FocusEvent) => {
        childProps.onBlur?.(e);
        handleBlur();
      },
      'aria-describedby': isVisible ? 'tooltip-content' : undefined,
    });
  };

  const childWithEvents = renderChild();

  if (!isVisible) return childWithEvents;

  return (
    <>
      {childWithEvents}
      <Portal>
        <div
          ref={tooltipRef}
          id="tooltip-content"
          role="tooltip"
          className={cn(
            'fixed z-[700] pointer-events-none animate-in fade-in-0 zoom-in-95 duration-100',
            positionStyles[position]
          )}
          style={{ transformOrigin: position === 'top' ? 'bottom center' : position === 'bottom' ? 'top center' : 'center' }}
        >
          <div
            className={cn(
              'px-3 py-1.5 text-xs font-medium text-white bg-[#1E293B] rounded shadow-lg whitespace-nowrap max-w-xs',
              className
            )}
          >
            {content}
          </div>
          <div
            className={cn(
              'absolute w-0 h-0 border-4 border-transparent',
              arrowStyles[position]
            )}
            aria-hidden="true"
          />
        </div>
      </Portal>
    </>
  );
}