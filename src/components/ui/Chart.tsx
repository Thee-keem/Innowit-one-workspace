import * as React from 'react';
import { cn } from '@/lib/utils';
import { formatKES } from '@/lib/utils';

export type ChartColor = 
  | 'alpineFrost'
  | 'slateBlue'
  | 'bloodOrange'
  | 'success'
  | 'warning'
  | 'danger'
  | 'info';

const CHART_COLORS: Record<ChartColor, string> = {
  alpineFrost: '#1B2436',
  slateBlue: '#1B2436',
  bloodOrange: '#E03616',
  success: '#10B981',
  warning: '#F59E0B',
  danger: '#EF4444',
  info: '#3B82F6',
};

export interface BarChartDataPoint {
  label: string;
  value: number;
  color?: ChartColor;
  secondaryValue?: number;
  secondaryColor?: ChartColor;
  tertiaryValue?: number;
  tertiaryColor?: ChartColor;
}

export interface BarChartProps {
  data: BarChartDataPoint[];
  maxValue?: number;
  height?: number;
  barHeight?: number;
  gap?: number;
  showValues?: boolean;
  valueFormatter?: (value: number) => string;
  className?: string;
  onBarClick?: (dataPoint: BarChartDataPoint, index: number) => void;
}

export function BarChart({
  data,
  maxValue,
  height = 200,
  barHeight = 24,
  gap = 8,
  showValues = true,
  valueFormatter = (v) => v.toLocaleString(),
  className,
  onBarClick,
}: BarChartProps) {
  const computedMax = maxValue ?? Math.max(...data.map((d) => d.value)) * 1.15;

  return (
    <div
      className={cn('space-y-4', className)}
      role="img"
      aria-label="Bar chart"
    >
      {data.map((d, index) => {
        const pct = Math.min(100, (d.value / computedMax) * 100);
        const secondaryPct = d.secondaryValue ? Math.min(100, (d.secondaryValue / computedMax) * 100) : 0;
        const tertiaryPct = d.tertiaryValue ? Math.min(100, (d.tertiaryValue / computedMax) * 100) : 0;

        const color = d.color ? CHART_COLORS[d.color] : CHART_COLORS.slateBlue;
        const secondaryColor = d.secondaryColor ? CHART_COLORS[d.secondaryColor] : CHART_COLORS.bloodOrange;
        const tertiaryColor = d.tertiaryColor ? CHART_COLORS[d.tertiaryColor] : CHART_COLORS.success;

        return (
          <div
            key={index}
            className="space-y-1"
            style={{ cursor: onBarClick ? 'pointer' : 'default' }}
            onClick={() => onBarClick?.(d, index)}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
              <span className="font-semibold text-[#0F172A] min-w-[2.5rem]">{d.label}</span>
              <div className="flex flex-wrap gap-3 sm:gap-4 text-[11px] text-[#54657E]">
                {showValues && (
                  <>
                    <span className="flex items-center gap-1.5">
                      <span className="h-3 w-3 rounded-xs" style={{ backgroundColor: color }} />
                      <span>Val: <strong className="text-[#0F172A]">{valueFormatter(d.value)}</strong></span>
                    </span>
                    {d.secondaryValue && (
                      <span className="flex items-center gap-1.5">
                        <span className="h-3 w-3 rounded-xs" style={{ backgroundColor: secondaryColor }} />
                        <span>Sec: <strong className="text-[#E03616]">{valueFormatter(d.secondaryValue)}</strong></span>
                      </span>
                    )}
                    {d.tertiaryValue && (
                      <span className="flex items-center gap-1.5">
                        <span className="h-3 w-3 rounded-xs" style={{ backgroundColor: tertiaryColor }} />
                        <span>Ter: <strong className="text-[#10B981]">{valueFormatter(d.tertiaryValue)}</strong></span>
                      </span>
                    )}
                  </>
                )}
              </div>
            </div>
            <div className="h-5 bg-[#F0F4F8] rounded-full overflow-hidden flex gap-1 p-0.5">
              <div
                className="h-full rounded-xs transition-all duration-500"
                style={{ width: `${pct}%`, backgroundColor: color }}
              />
              {d.secondaryValue && (
                <div
                  className="h-full rounded-xs transition-all duration-500"
                  style={{ width: `${secondaryPct * 0.7}%`, backgroundColor: secondaryColor }}
                />
              )}
              {d.tertiaryValue && (
                <div
                  className="h-full rounded-xs transition-all duration-500"
                  style={{ width: `${tertiaryPct * 0.3}%`, backgroundColor: tertiaryColor }}
                />
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export interface PieChartDataPoint {
  label: string;
  value: number;
  color?: ChartColor;
}

export interface PieChartProps {
  data: PieChartDataPoint[];
  size?: number;
  strokeWidth?: number;
  innerRadius?: number;
  showLabels?: boolean;
  showValues?: boolean;
  className?: string;
  onSliceClick?: (dataPoint: PieChartDataPoint, index: number) => void;
}

export function PieChart({
  data,
  size = 200,
  strokeWidth = 2,
  innerRadius = 0,
  showLabels = true,
  showValues = true,
  className,
  onSliceClick,
}: PieChartProps) {
  const total = data.reduce((sum, d) => sum + d.value, 0);
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  let currentAngle = -Math.PI / 2;

  return (
    <div
      className={cn('inline-flex flex-col items-center max-w-full', className)}
      role="img"
      aria-label="Pie chart"
    >
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="w-full h-auto"
        style={{ maxWidth: size }}
        aria-hidden="true"
      >
        {data.map((d, index) => {
          const sliceAngle = (d.value / total) * 2 * Math.PI;
          const startAngle = currentAngle;
          const endAngle = currentAngle + sliceAngle;
          
          currentAngle = endAngle;

          const x1 = size / 2 + radius * Math.cos(startAngle);
          const y1 = size / 2 + radius * Math.sin(startAngle);
          const x2 = size / 2 + radius * Math.cos(endAngle);
          const y2 = size / 2 + radius * Math.sin(endAngle);
          const largeArc = sliceAngle > Math.PI ? 1 : 0;

          const color = d.color ? CHART_COLORS[d.color] : CHART_COLORS.slateBlue;

          const pathData = [
            `M ${size / 2} ${size / 2}`,
            `L ${x1} ${y1}`,
            `A ${radius} ${radius} 0 ${largeArc} 1 ${x2} ${y2}`,
            `Z`,
          ].join(' ');

          return (
            <g key={index}>
              <path
                d={pathData}
                fill={color}
                stroke="#FFFFFF"
                strokeWidth={strokeWidth}
                onClick={() => onSliceClick?.(d, index)}
                style={{ cursor: onSliceClick ? 'pointer' : 'default' }}
              >
                <title>{d.label}: {d.value.toLocaleString()}</title>
              </path>
              {showLabels && sliceAngle > 0.3 && (
                <text
                  x={size / 2 + (radius * 0.6) * Math.cos(startAngle + sliceAngle / 2)}
                  y={size / 2 + (radius * 0.6) * Math.sin(startAngle + sliceAngle / 2)}
                  dominantBaseline="middle"
                  textAnchor="middle"
                  fontSize="10"
                  fill="#FFFFFF"
                  fontWeight="bold"
                >
                  {((d.value / total) * 100).toFixed(0)}%
                </text>
              )}
            </g>
          );
        })}
      </svg>
      {showLabels && (
        <div className="flex flex-wrap justify-center gap-2 mt-3 text-[10px] text-[#54657E]">
          {data.map((d, index) => (
            <span key={index} className="flex items-center gap-1">
              <span className="h-3 w-3 rounded" style={{ backgroundColor: d.color ? CHART_COLORS[d.color] : CHART_COLORS.slateBlue }} />
              <span className="text-[10px] text-[#334155]">{d.label} {((d.value / total) * 100).toFixed(0)}%</span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export interface SparklineProps {
  data: number[];
  color?: ChartColor;
  width?: number;
  height?: number;
  strokeWidth?: number;
  showArea?: boolean;
  className?: string;
}

export function Sparkline({
  data,
  color = 'bloodOrange',
  width = 120,
  height = 40,
  strokeWidth = 2,
  showArea = true,
  className,
}: SparklineProps) {
  const maxVal = Math.max(...data, 1);
  const minVal = Math.min(...data);
  const range = maxVal - minVal || 1;

  const points = data.map((value, index) => {
    const x = (index / (data.length - 1)) * width;
    const y = height - ((value - minVal) / range) * height;
    return `${x},${y}`;
  }).join(' ');

  const areaPath = `M 0 ${height} L ${points} L ${width} ${height} Z`;

  const strokeColor = CHART_COLORS[color];

  return (
    <div className={cn('inline-flex flex-col items-center max-w-full', className)} style={{ maxWidth: width }}>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto" aria-hidden="true">
        <path
          d={areaPath}
          fill={strokeColor}
          fillOpacity={0.15}
        />
        <path
          d={`M ${points}`}
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

export interface ChartLegendProps {
  items: Array<{
    label: string;
    color: ChartColor;
    value?: number;
    valueFormatter?: (v: number) => string;
  }>;
  columns?: number;
  className?: string;
}

export function ChartLegend({
  items,
  columns = 3,
  className,
}: ChartLegendProps) {
  return (
    <div
      className={cn(
        'grid',
        { 'grid-cols-1': columns === 1, 'grid-cols-1 sm:grid-cols-2': columns === 2, 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3': columns >= 3 },
        'gap-2',
        className
      )}
    >
      {items.map((item, index) => (
        <div key={index} className="flex items-center gap-1.5 text-xs">
          <span className="h-3 w-3 rounded" style={{ backgroundColor: CHART_COLORS[item.color] }} />
          <span className="text-[#334155]">{item.label}</span>
          {item.value !== undefined && (
            <span className="font-mono text-[#0F172A]">
              {item.valueFormatter ? item.valueFormatter(item.value) : item.value.toLocaleString()}
            </span>
          )}
        </div>
      ))}
    </div>
  );
}

export interface TrendIndicatorProps {
  value: number;
  label?: string;
  isPositive?: boolean;
  className?: string;
}

export function TrendIndicator({ value, label, isPositive = true, className }: TrendIndicatorProps) {
  return (
    <span className={cn('flex items-center gap-1 text-sm font-medium', isPositive ? 'text-[#10B981]' : 'text-[#EF4444]', className)}>
      {isPositive ? <span>▲</span> : <span>▼</span>}
      <span>{Math.abs(value)}%</span>
      {label && <span className="text-[#94A3B8]">{label}</span>}
    </span>
  );
}

export { CHART_COLORS };
