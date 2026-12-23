import * as React from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  hint?: string;
  options: SelectOption[];
  placeholder?: string;
  fullWidth?: boolean;
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({
    className,
    label,
    error,
    hint,
    options,
    placeholder,
    fullWidth = true,
    id,
    disabled,
    required,
    'aria-describedby': ariaDescribedBy,
    ...props
  }, ref) => {
    const selectId = id || React.useId();
    const errorId = error ? `${selectId}-error` : undefined;
    const hintId = hint ? `${selectId}-hint` : undefined;
    const describedBy = [errorId, hintId, ariaDescribedBy].filter(Boolean).join(' ') || undefined;

    return (
      <div className={cn('w-full', fullWidth && 'w-full')}>
        {label && (
          <label htmlFor={selectId} className="block text-xs font-semibold text-[#334155] mb-1.5">
            {label}
            {required && <span className="text-[#E03616] ml-0.5" aria-hidden="true">*</span>}
          </label>
        )}
        <div className="relative">
          <select
            ref={ref}
            id={selectId}
            disabled={disabled}
            required={required}
            aria-invalid={error ? 'true' : 'false'}
            aria-describedby={describedBy}
            className={cn(
              'block w-full appearance-none rounded-md border bg-white text-[#0F172A]',
              'transition-all duration-150',
              'focus:outline-none focus:ring-2 focus:ring-[#E03616] focus:border-transparent',
              'disabled:bg-[#F0F4F8] disabled:text-[#64748B] disabled:cursor-not-allowed',
              'px-4 py-2.5 pr-10',
              'text-[13px]',
              error
                ? 'border-[#EF4444] focus:ring-[#FEF2F2]'
                : 'border-[#D8E2EC] hover:border-[#C4D2E0]',
              className
            )}
            {...props}
          >
            {placeholder && (
              <option value="" disabled>
                {placeholder}
              </option>
            )}
            {options.map((option) => (
              <option key={option.value} value={option.value} disabled={option.disabled}>
                {option.label}
              </option>
            ))}
          </select>
          <div className="absolute inset-y-0 right-0 flex items-center pr-3 text-[#94A3B8] pointer-events-none">
            <ChevronDown size={16} className="shrink-0" />
          </div>
        </div>
        {error && (
          <p id={errorId} className="mt-1.5 text-xs text-[#EF4444] flex items-center gap-1" role="alert">
            <svg className="h-3 w-3 shrink-0" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
              <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
            </svg>
            {error}
          </p>
        )}
        {hint && !error && (
          <p id={hintId} className="mt-1.5 text-xs text-[#94A3B8]">{hint}</p>
        )}
      </div>
    );
  }
);
Select.displayName = 'Select';