import React, { useMemo, useState } from 'react';
import { formatPKR } from '../utils/format';

export interface ChartDatum {
  label: string;
  sales: number;
  purchases: number;
  expenses: number;
  profit: number;
}

interface SalesChartProps {
  daily: ChartDatum[];
  weekly: ChartDatum[];
  monthly: ChartDatum[];
  showProfitSeries?: boolean;
}

export function SalesChart({ daily, weekly, monthly, showProfitSeries = true }: SalesChartProps) {
  const [period, setPeriod] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const data = useMemo(() => {
    if (period === 'weekly') return weekly;
    if (period === 'monthly') return monthly;
    return daily;
  }, [period, daily, weekly, monthly]);

  const maxVal = useMemo(() => {
    let m = 1000;
    for (const d of data) {
      m = Math.max(m, d.sales, d.purchases, d.expenses, Math.abs(d.profit));
    }
    return Math.ceil(m * 1.15);
  }, [data]);

  const width = 760;
  const height = 240;
  const padLeft = 64;
  const padRight = 16;
  const padTop = 18;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const hovered = hoverIdx !== null ? data[hoverIdx] : null;

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h3 className="text-base font-bold text-slate-900">
            Sales, Purchases & Profit Trend
          </h3>
          <p className="text-xs text-slate-500">
            {period === 'daily'
              ? 'Last 14 days (PKT)'
              : period === 'weekly'
              ? 'Last 8 weeks'
              : 'Last 6 months'}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden sm:flex items-center gap-4 text-xs text-slate-600">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-emerald-600 inline-block" />
              Sales
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-slate-400 inline-block" />
              Purchases
            </span>
            {showProfitSeries && (
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-amber-500 inline-block" />
                Gross Profit
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['daily', 'weekly', 'monthly'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors capitalize whitespace-nowrap cursor-pointer ${
                  period === p
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        </div>
      </div>

      {hovered ? (
        <div className="mb-2 px-3 py-1.5 bg-emerald-50/70 border border-emerald-200/80 rounded-lg text-xs text-slate-800 flex flex-wrap items-center gap-4 font-mono-num">
          <span className="font-semibold text-emerald-900">{hovered.label}</span>
          <span>Sales: {formatPKR(hovered.sales)}</span>
          <span>Purchases: {formatPKR(hovered.purchases)}</span>
          <span>Expenses: {formatPKR(hovered.expenses)}</span>
          {showProfitSeries && <span>Gross Profit: {formatPKR(hovered.profit)}</span>}
        </div>
      ) : (
        <div className="mb-2 px-3 py-1.5 bg-slate-50 border border-slate-100 rounded-lg text-xs text-slate-500">
          Hover any bar group to inspect exact PKR figures for that period.
        </div>
      )}

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto min-w-[540px]"
          role="img"
          aria-label="Sales and purchases chart"
        >
          {[0, 0.25, 0.5, 0.75, 1].map((tick) => {
            const y = padTop + plotH * (1 - tick);
            const val = Math.round(maxVal * tick);
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="#E2E8F0"
                  strokeDasharray={tick === 0 ? undefined : '3 3'}
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-400 text-[10px]"
                  style={{ fontFamily: 'JetBrains Mono, monospace' }}
                >
                  {val >= 1000 ? `${Math.round(val / 1000)}k` : val}
                </text>
              </g>
            );
          })}

          {data.map((d, idx) => {
            const groupW = plotW / Math.max(1, data.length);
            const xCenter = padLeft + groupW * idx + groupW / 2;
            const barW = Math.min(14, Math.max(5, groupW * 0.22));
            const salesH = Math.max(2, (d.sales / maxVal) * plotH);
            const purH = Math.max(2, (d.purchases / maxVal) * plotH);
            const profitH = Math.max(2, (Math.max(0, d.profit) / maxVal) * plotH);

            return (
              <g
                key={d.label}
                onMouseEnter={() => setHoverIdx(idx)}
                onMouseLeave={() => setHoverIdx(null)}
                className="cursor-pointer"
              >
                <rect
                  x={xCenter - groupW / 2}
                  y={padTop}
                  width={groupW}
                  height={plotH}
                  fill={hoverIdx === idx ? 'rgba(5, 150, 105, 0.05)' : 'transparent'}
                />
                <rect
                  x={xCenter - barW * 1.5 - 2}
                  y={padTop + plotH - salesH}
                  width={barW}
                  height={d.sales > 0 ? salesH : 0}
                  rx={2}
                  fill="#059669"
                />
                <rect
                  x={xCenter - barW * 0.5}
                  y={padTop + plotH - purH}
                  width={barW}
                  height={d.purchases > 0 ? purH : 0}
                  rx={2}
                  fill="#94A3B8"
                />
                {showProfitSeries && (
                  <rect
                    x={xCenter + barW * 0.5 + 2}
                    y={padTop + plotH - profitH}
                    width={barW}
                    height={d.profit > 0 ? profitH : 0}
                    rx={2}
                    fill="#F59E0B"
                  />
                )}
                <text
                  x={xCenter}
                  y={height - 10}
                  textAnchor="middle"
                  className="fill-slate-500 text-[10px]"
                >
                  {d.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
