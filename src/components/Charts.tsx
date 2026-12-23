import { useId } from 'react';
import { fmtInt, fmtPct } from '../lib/format';

interface Pt {
  x: number;
  y: number;
}

function smoothPath(points: Pt[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[i - 1] ?? points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] ?? p2;
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${c1x} ${c1y}, ${c2x} ${c2y}, ${p2.x} ${p2.y}`;
  }
  return d;
}

function niceMax(value: number): number {
  if (value <= 0) return 1;
  const exponent = Math.floor(Math.log10(value));
  const fraction = value / 10 ** exponent;
  const niceFraction = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10;
  return niceFraction * 10 ** exponent;
}

export function Sparkline({
  values,
  color = '#15181F',
  width = 112,
  height = 36,
}: {
  values: number[];
  color?: string;
  width?: number;
  height?: number;
}) {
  const gradientId = useId().replace(/:/g, '');
  const padded = values.length >= 2 ? values : [values[0] ?? 0, values[0] ?? 0];
  const max = Math.max(...padded, 1e-9);
  const min = Math.min(...padded, 0);
  const span = max - min || 1;
  const padX = 3;
  const padY = 5;
  const points = padded.map((value, index) => ({
    x: padX + (index / (padded.length - 1)) * (width - padX * 2),
    y: padY + (1 - (value - min) / span) * (height - padY * 2),
  }));
  const line = smoothPath(points);
  const area = `${line} L ${points[points.length - 1].x} ${height - 1} L ${points[0].x} ${height - 1} Z`;
  const last = points[points.length - 1];

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="sparkline" aria-hidden="true">
      <defs>
        <linearGradient id={`sp-${gradientId}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.22" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#sp-${gradientId})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={last.x} cy={last.y} r="2.6" fill={color} />
    </svg>
  );
}

interface TrendDatum {
  label: string;
  value: number;
}

export function TrendChart({
  data,
  color = '#15181F',
  height = 240,
  formatValue = (value: number) => fmtInt(value),
  formatAxis = (value: number) => fmtInt(value),
  emptyLabel = 'Waiting for traffic…',
}: {
  data: TrendDatum[];
  color?: string;
  height?: number;
  formatValue?: (value: number) => string;
  formatAxis?: (value: number) => string;
  emptyLabel?: string;
}) {
  const gradientId = useId().replace(/:/g, '');
  const width = 760;
  const margin = { top: 16, right: 18, bottom: 28, left: 54 };
  const innerW = width - margin.left - margin.right;
  const innerH = height - margin.top - margin.bottom;
  const values = data.map((item) => item.value);
  const max = Math.max(...values, 0);
  const top = niceMax(max <= 0 ? 1 : max * 1.12);
  const pointCount = Math.max(data.length, 1);
  const points: Pt[] = data.map((item, index) => ({
    x: margin.left + (data.length === 1 ? innerW / 2 : (index / (data.length - 1)) * innerW),
    y: margin.top + (1 - item.value / top) * innerH,
  }));
  const line = data.length > 0 ? smoothPath(points) : '';
  const baseline = margin.top + innerH;
  const area = data.length > 0 ? `${line} L ${points[points.length - 1].x} ${baseline} L ${points[0].x} ${baseline} Z` : '';
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const xTickIndices = [0, Math.floor((pointCount - 1) / 3), Math.floor(((pointCount - 1) * 2) / 3), pointCount - 1].filter(
    (index, position, list) => list.indexOf(index) === position,
  );

  return (
    <div className="trend-chart">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Traffic trend chart">
        <defs>
          <linearGradient id={`tr-${gradientId}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.2" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((fraction) => {
          const y = margin.top + (1 - fraction) * innerH;
          return (
            <g key={fraction}>
              <line x1={margin.left} x2={width - margin.right} y1={y} y2={y} stroke="#ECE8DF" strokeDasharray={fraction === 0 ? undefined : '3 5'} />
              <text x={margin.left - 10} y={y + 3.5} textAnchor="end" className="chart-axis-label">
                {formatAxis(top * fraction)}
              </text>
            </g>
          );
        })}
        {data.length > 0 && (
          <>
            <path d={area} fill={`url(#tr-${gradientId})`} />
            <path d={line} fill="none" stroke={color} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
            {points.map((point, index) => (
              <g key={`${data[index].label}-${index}`}>
                {index === points.length - 1 ? (
                  <>
                    <circle cx={point.x} cy={point.y} r="8" fill={color} opacity="0.14" />
                    <circle cx={point.x} cy={point.y} r="4.2" fill="#FFFFFF" stroke={color} strokeWidth="2.6" />
                  </>
                ) : (
                  <circle cx={point.x} cy={point.y} r="8" fill="transparent">
                    <title>{`${data[index].label} · ${formatValue(data[index].value)}`}</title>
                  </circle>
                )}
              </g>
            ))}
          </>
        )}
        {data.length > 0 &&
          xTickIndices.map((index) => (
            <text
              key={index}
              x={points[index].x}
              y={height - 7}
              textAnchor={index === 0 ? 'start' : index === pointCount - 1 ? 'end' : 'middle'}
              className="chart-axis-label"
            >
              {data[index].label}
            </text>
          ))}
        {data.length === 0 && (
          <text x={width / 2} y={margin.top + innerH / 2} textAnchor="middle" className="chart-empty-label">
            {emptyLabel}
          </text>
        )}
      </svg>
    </div>
  );
}

interface SeriesLine {
  label: string;
  color: string;
  values: number[];
}

export function MultiLineChart({
  series,
  labels,
  height = 190,
  formatValue = (value: number) => value.toFixed(3),
}: {
  series: SeriesLine[];
  labels: string[];
  height?: number;
  formatValue?: (value: number) => string;
}) {
  const width = 560;
  const margin = { top: 14, right: 12, bottom: 24, left: 43 };
  const innerW = width - margin.left - margin.right;
  const innerH = height - margin.top - margin.bottom;
  const all = series.flatMap((line) => line.values);
  const rawMin = Math.min(...all);
  const rawMax = Math.max(...all);
  const pad = (rawMax - rawMin || Math.abs(rawMax) || 1) * 0.14;
  const min = Math.max(0, rawMin - pad);
  const max = rawMax + pad;
  const count = Math.max(all.length / Math.max(series.length, 1), 2);
  const xFor = (index: number) => margin.left + (index / Math.max(count - 1, 1)) * innerW;
  const yFor = (value: number) => margin.top + (1 - (value - min) / (max - min || 1)) * innerH;
  const ticks = [0, 0.5, 1];

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="multi-line-chart" role="img" aria-label="Model loss by epoch">
      {ticks.map((fraction) => {
        const value = min + (max - min) * fraction;
        const y = yFor(value);
        return (
          <g key={fraction}>
            <line x1={margin.left} x2={width - margin.right} y1={y} y2={y} stroke="#ECE8DF" strokeDasharray="3 5" />
            <text x={margin.left - 8} y={y + 3.5} textAnchor="end" className="chart-axis-label">
              {value.toFixed(3)}
            </text>
          </g>
        );
      })}
      {series.map((line) => {
        const points = line.values.map((value, index) => ({ x: xFor(index), y: yFor(value) }));
        return (
          <g key={line.label}>
            <path d={smoothPath(points)} fill="none" stroke={line.color} strokeWidth="2.4" strokeLinecap="round" />
            {points.map((point, index) => (
              <circle key={index} cx={point.x} cy={point.y} r="7" fill="transparent">
                <title>{`${line.label} · ${labels[index] ?? ''} · ${formatValue(line.values[index])}`}</title>
              </circle>
            ))}
          </g>
        );
      })}
      {labels.length > 0 && (
        <>
          <text x={margin.left} y={height - 5} textAnchor="start" className="chart-axis-label">
            {labels[0]}
          </text>
          <text x={width - margin.right} y={height - 5} textAnchor="end" className="chart-axis-label">
            {labels[labels.length - 1]}
          </text>
        </>
      )}
    </svg>
  );
}

export function DonutChart({
  segments,
  centerValue,
  centerLabel,
}: {
  segments: Array<{ label: string; value: number; color: string }>;
  centerValue: string;
  centerLabel: string;
}) {
  const total = segments.reduce((sum, segment) => sum + segment.value, 0);
  const radius = 62;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <div className="donut-wrap">
      <svg viewBox="0 0 180 180" className="donut" role="img" aria-label={`${centerLabel}: ${centerValue}`}>
        <circle cx="90" cy="90" r={radius} fill="none" stroke="#EFEBE3" strokeWidth="22" />
        {total > 0 &&
          segments.map((segment) => {
            if (segment.value <= 0) return null;
            const fraction = segment.value / total;
            const length = Math.max(0, fraction * circumference - 2.2);
            const dashOffset = -offset * circumference;
            offset += fraction;
            return (
              <circle
                key={segment.label}
                cx="90"
                cy="90"
                r={radius}
                fill="none"
                stroke={segment.color}
                strokeWidth="22"
                strokeDasharray={`${length} ${circumference - length}`}
                strokeDashoffset={dashOffset}
                transform="rotate(-90 90 90)"
              >
                <title>{`${segment.label}: ${fmtInt(segment.value)} (${fmtPct(fraction)})`}</title>
              </circle>
            );
          })}
      </svg>
      <div className="donut-center">
        <strong>{centerValue}</strong>
        <span>{centerLabel}</span>
      </div>
    </div>
  );
}
