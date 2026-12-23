import * as React from 'react';
import { cn } from '@/lib/utils';
import { ChevronUp, ChevronDown } from 'lucide-react';

export interface Column<T> {
  key: string;
  header: string;
  accessor: keyof T | ((row: T) => React.ReactNode);
  width?: string;
  minWidth?: string;
  maxWidth?: string;
  align?: 'left' | 'center' | 'right';
  sortable?: boolean;
  render?: (value: unknown, row: T, index: number) => React.ReactNode;
  className?: string;
  headerClassName?: string;
}

export interface TableProps<T> {
  columns: Column<T>[];
  data: T[];
  keyAccessor: (row: T) => string;
  isLoading?: boolean;
  emptyMessage?: string;
  emptyIcon?: React.ReactNode;
  onRowClick?: (row: T) => void;
  sortColumn?: string;
  sortDirection?: 'asc' | 'desc';
  onSort?: (column: string) => void;
  selectionMode?: 'none' | 'single' | 'multiple';
  selectedKeys?: Set<string>;
  onSelectionChange?: (keys: Set<string>) => void;
  rowClassName?: (row: T, index: number) => string;
  stickyHeader?: boolean;
  maxHeight?: string;
  showBorders?: boolean;
  compact?: boolean;
}

interface CheckboxProps extends React.InputHTMLAttributes<HTMLInputElement> {
  indeterminate?: boolean;
}

const Checkbox = React.forwardRef<HTMLInputElement, CheckboxProps>(
  ({ indeterminate, ...props }, ref) => {
    const inputRef = React.useRef<HTMLInputElement>(null);
    const mergedRef = React.useCallback(
      (node: HTMLInputElement | null) => {
        inputRef.current = node;
        if (typeof ref === 'function') {
          ref(node);
        } else if (ref) {
          ref.current = node;
        }
      },
      [ref]
    );

    React.useEffect(() => {
      if (inputRef.current && indeterminate !== undefined) {
        inputRef.current.indeterminate = indeterminate;
      }
    }, [indeterminate]);

    return <input ref={mergedRef} type="checkbox" {...props} />;
  }
);
Checkbox.displayName = 'Checkbox';

export function Table<T>({
  columns,
  data,
  keyAccessor,
  isLoading = false,
  emptyMessage = 'No data available',
  emptyIcon,
  onRowClick,
  sortColumn,
  sortDirection,
  onSort,
  selectionMode = 'none',
  selectedKeys = new Set(),
  onSelectionChange,
  rowClassName,
  stickyHeader = true,
  maxHeight,
  showBorders = true,
  compact = false,
}: TableProps<T>) {
  const [hoveredRow, setHoveredRow] = React.useState<string | null>(null);

  const handleHeaderClick = (column: Column<T>) => {
    if (column.sortable && onSort) {
      onSort(column.key);
    }
  };

  const handleRowClick = (row: T) => {
    if (onRowClick) {
      onRowClick(row);
    }
  };

  const handleCheckboxChange = (rowKey: string, checked: boolean) => {
    if (onSelectionChange) {
      const newKeys = new Set(selectedKeys);
      if (checked) {
        newKeys.add(rowKey);
      } else {
        newKeys.delete(rowKey);
      }
      onSelectionChange(newKeys);
    }
  };

  const handleSelectAll = (checked: boolean) => {
    if (onSelectionChange) {
      if (checked) {
        const allKeys = new Set(data.map(keyAccessor));
        onSelectionChange(allKeys);
      } else {
        onSelectionChange(new Set());
      }
    }
  };

  const allSelected = data.length > 0 && data.every((row) => selectedKeys.has(keyAccessor(row)));
  const someSelected = data.some((row) => selectedKeys.has(keyAccessor(row)));

  if (isLoading) {
    return (
      <div className="rounded-xl border border-[#D8E2EC] bg-white overflow-hidden">
        <div style={{ maxHeight }} className="overflow-auto">
          <table className="w-full border-collapse">
            <thead className={cn('bg-[#F8FAFC]', stickyHeader && 'sticky top-0 z-10')}>
              <tr>
                {selectionMode !== 'none' && (
                  <th className="px-4 py-3 text-left" style={{ width: '40px' }}>
                    <div className="flex items-center justify-center">
                      <Checkbox
                        checked={allSelected}
                        indeterminate={someSelected && !allSelected}
                        onChange={(e) => handleSelectAll(e.target.checked)}
                        className="h-4 w-4 rounded border-[#D8E2EC] text-[#E03616] focus:ring-2 focus:ring-[#E03616]"
                        aria-label="Select all rows"
                      />
                    </div>
                  </th>
                )}
                {columns.map((column) => (
                  <th
                    key={column.key}
                    className={cn(
                      'px-4 py-3 text-left',
                      'text-xs font-bold uppercase tracking-wider text-[#64748B]',
                      'bg-[#F8FAFC] border-b border-[#D8E2EC]',
                      column.headerClassName
                    )}
                    style={{
                      width: column.width,
                      minWidth: column.minWidth,
                      maxWidth: column.maxWidth,
                      textAlign: column.align,
                    }}
                    scope="col"
                  >
                    {column.sortable ? (
                      <button
                        onClick={() => handleHeaderClick(column)}
                        className="flex items-center gap-1 hover:text-[#0F172A] transition-colors"
                        aria-sort={
                          sortColumn === column.key
                            ? sortDirection === 'asc'
                              ? 'ascending'
                              : 'descending'
                            : 'none'
                        }
                      >
                        {column.header}
                        {sortColumn === column.key && (
                          sortDirection === 'asc' ? <ChevronUp size={14} /> : <ChevronDown size={14} />
                        )}
                      </button>
                    ) : (
                      column.header
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: 5 }).map((_, i) => (
                <tr key={i} className="animate-pulse">
                  {selectionMode !== 'none' && <td className="px-4 py-3" />}
                  {columns.map((column) => (
                    <td key={column.key} className="px-4 py-3 border-b border-[#E8EEF5]">
                      <div className="h-4 bg-[#E8EEF5] rounded w-3/4" />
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

  if (data.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-white">
        <div className="flex flex-col items-center justify-center py-12 px-6 text-center">
          {emptyIcon || (
            <svg
              className="w-12 h-12 text-[#CBD5E1] mb-3"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.5}
                d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
              />
            </svg>
          )}
          <p className="text-sm text-[#64748B]">{emptyMessage}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-[#D8E2EC] bg-white overflow-hidden">
      <div
        style={{ maxHeight }}
        className="overflow-auto"
        role="grid"
        aria-label="Data table"
      >
        <table className="w-full border-collapse">
          <thead className={cn('bg-[#F8FAFC]', stickyHeader && 'sticky top-0 z-10')}>
            <tr>
              {selectionMode !== 'none' && (
                <th
                  className="px-4 py-3 text-left"
                  style={{ width: '40px' }}
                  scope="col"
                >
                  <div className="flex items-center justify-center">
                    <Checkbox
                      checked={allSelected}
                      indeterminate={someSelected && !allSelected}
                      onChange={(e) => handleSelectAll(e.target.checked)}
                      className="h-4 w-4 rounded border-[#D8E2EC] text-[#E03616] focus:ring-2 focus:ring-[#E03616]"
                      aria-label="Select all rows"
                    />
                  </div>
                </th>
              )}
              {columns.map((column) => (
                <th
                  key={column.key}
                  className={cn(
                    'px-4 py-3 text-left',
                    compact ? 'py-2' : '',
                    'text-xs font-bold uppercase tracking-wider text-[#64748B]',
                    'bg-[#F8FAFC] border-b border-[#D8E2EC]',
                    column.headerClassName
                  )}
                  style={{
                    width: column.width,
                    minWidth: column.minWidth,
                    maxWidth: column.maxWidth,
                    textAlign: column.align,
                  }}
                  scope="col"
                >
                  {column.sortable ? (
                    <button
                      onClick={() => handleHeaderClick(column)}
                      className="flex items-center gap-1 hover:text-[#0F172A] transition-colors"
                      aria-sort={
                        sortColumn === column.key
                          ? sortDirection === 'asc'
                            ? 'ascending'
                            : 'descending'
                          : 'none'
                      }
                    >
                      {column.header}
                      {sortColumn === column.key && (
                        sortDirection === 'asc' ? <ChevronUp size={14} /> : <ChevronDown size={14} />
                      )}
                    </button>
                  ) : (
                    column.header
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.map((row, index) => {
              const rowKey = keyAccessor(row);
              const isSelected = selectedKeys.has(rowKey);
              const isHovered = hoveredRow === rowKey;

              return (
                <tr
                  key={rowKey}
                  className={cn(
                    'transition-colors duration-100',
                    'border-b border-[#E8EEF5]',
                    'last:border-b-0',
                    isSelected && 'bg-[#FEF2F1]',
                    isHovered && !isSelected && 'bg-[#F8FAFC]',
                    onRowClick && 'cursor-pointer',
                    rowClassName?.(row, index)
                  )}
                  onMouseEnter={() => setHoveredRow(rowKey)}
                  onMouseLeave={() => setHoveredRow(null)}
                  onClick={() => handleRowClick(row)}
                  tabIndex={onRowClick ? 0 : undefined}
                  onKeyDown={(e) => {
                    if (onRowClick && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault();
                      handleRowClick(row);
                    }
                  }}
                  aria-selected={isSelected}
                >
                  {selectionMode !== 'none' && (
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-center">
                        <Checkbox
                          checked={isSelected}
                          onChange={(e) => {
                            e.stopPropagation();
                            handleCheckboxChange(rowKey, e.target.checked);
                          }}
                          className="h-4 w-4 rounded border-[#D8E2EC] text-[#E03616] focus:ring-2 focus:ring-[#E03616]"
                          aria-label={`Select row ${index + 1}`}
                        />
                      </div>
                    </td>
                  )}
                  {columns.map((column) => {
                    const value = typeof column.accessor === 'function'
                      ? column.accessor(row)
                      : row[column.accessor as keyof T];

                    const renderedValue = column.render
                      ? column.render(value, row, index)
                      : (value as React.ReactNode);

                    return (
                      <td
                        key={column.key}
                        className={cn(
                          'px-4 py-3',
                          compact ? 'py-2' : '',
                          'text-sm text-[#334155]',
                          showBorders && 'border-b border-[#E8EEF5]',
                          'last:border-b-0',
                          column.className
                        )}
                        style={{
                          textAlign: column.align,
                          width: column.width,
                          minWidth: column.minWidth,
                          maxWidth: column.maxWidth,
                        }}
                      >
                        {renderedValue}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}