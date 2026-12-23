import * as React from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Portal } from './Portal';

export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | 'full';
  showCloseButton?: boolean;
  closeOnOverlayClick?: boolean;
  closeOnEscape?: boolean;
  footer?: React.ReactNode;
}

const maxWidthMap = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-lg',
  xl: 'max-w-xl',
  '2xl': 'max-w-2xl',
  full: 'max-w-[95vw]',
};

export function Modal({
  isOpen,
  onClose,
  title,
  description,
  children,
  maxWidth = 'lg',
  showCloseButton = true,
  closeOnOverlayClick = true,
  closeOnEscape = true,
  footer,
}: ModalProps) {
  const titleId = React.useId();
  const descriptionId = description ? React.useId() : undefined;

  React.useEffect(() => {
    if (!isOpen || !closeOnEscape) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, closeOnEscape, onClose]);

  React.useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    }
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <Portal>
      <div
        className="fixed inset-0 z-[500] flex items-center justify-center p-3 sm:p-4 bg-[#0F172A]/70 backdrop-blur-xs animate-in fade-in duration-150"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        onClick={closeOnOverlayClick ? onClose : undefined}
      >
        <div
          className={cn(
            'w-full rounded-xl border border-[#D8E2EC] bg-white shadow-2xl flex flex-col max-h-[90vh] overflow-hidden animate-in zoom-in-95 duration-150',
            maxWidthMap[maxWidth]
          )}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-start justify-between border-b border-[#D8E2EC] px-4 sm:px-6 py-3 sm:py-4 bg-[#F8FAFC] gap-3 sm:gap-4">
            <div className="flex-1 min-w-0">
              <h2 id={titleId} className="text-sm font-bold text-[#0F172A] tracking-wide truncate">
                {title}
              </h2>
              {description && (
                <p id={descriptionId} className="mt-1 text-xs text-[#54657E]">
                  {description}
                </p>
              )}
            </div>
            {showCloseButton && (
              <button
                onClick={onClose}
                className="flex-shrink-0 rounded p-1.5 text-[#54657E] hover:bg-[#E8EEF5] hover:text-[#0F172A] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E03616]"
                title="Close (ESC)"
                aria-label="Close dialog"
              >
                <X size={18} />
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-white">{children}</div>

          {footer && (
            <div className="flex flex-wrap items-center justify-end gap-2 sm:gap-3 border-t border-[#D8E2EC] px-4 sm:px-6 py-3 sm:py-4 bg-[#F8FAFC]">
              {footer}
            </div>
          )}
        </div>
      </div>
    </Portal>
  );
}