import * as React from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | '2xl';
}

const maxWidthMap = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-lg',
  xl: 'max-w-xl',
  '2xl': 'max-w-2xl',
};

export function Modal({
  isOpen,
  onClose,
  title,
  description,
  children,
  maxWidth = 'lg',
}: ModalProps) {
  const titleId = React.useId();
  const prevFocusRef = React.useRef<HTMLElement | null>(null);

  React.useEffect(() => {
    if (isOpen) {
      prevFocusRef.current = document.activeElement as HTMLElement | null;
    } else if (prevFocusRef.current) {
      prevFocusRef.current.focus?.();
      prevFocusRef.current = null;
    }
  }, [isOpen]);

  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-[#0F172A]/45 backdrop-blur-[2.5px] animate-backdrop-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={cn(
          'w-full rounded-2xl border border-[#D8E2EC] bg-white shadow-[0_24px_60px_-12px_rgba(15,23,42,0.28)] flex flex-col max-h-[92dvh] overflow-hidden animate-modal-in',
          maxWidthMap[maxWidth]
        )}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#EEF2F6] px-5 py-4 sm:px-6 bg-white shrink-0">
          <div className="min-w-0">
            <h2 id={titleId} className="text-[15px] font-semibold text-[#0F172A] tracking-[-0.015em]">
              {title}
            </h2>
            {description && (
              <p className="mt-1 text-xs text-[#64748B] leading-relaxed">{description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 min-h-[36px] min-w-[36px] flex items-center justify-center shrink-0 text-[#64748B] hover:bg-[#EDF2F7] hover:text-[#0F172A] active:scale-[0.94] transition-[background-color,color,transform] duration-150 cursor-pointer"
            title="Close (ESC)"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 sm:p-6 bg-white">{children}</div>
      </div>
    </div>
  );
}
