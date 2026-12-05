import React, { useMemo, useState } from 'react';
import { BarChart3 } from 'lucide-react';
import {
  BudgetBreakdown,
  CURRENCIES,
  CurrencyCode,
  ItineraryDay,
} from '../types/trip';

interface BudgetChartProps {
  days: ItineraryDay[];
  breakdown: BudgetBreakdown;
  budgetTarget: number;
  currency: CurrencyCode;
  totalDays: number;
}

const SERIES_META: Array<{
  key: keyof BudgetBreakdown;
  label: string;
  color: string;
}> = [
  { key: 'accommodation', label: 'Accommodation', color: '#0F3D5E' },
  { key: 'food', label: 'Food & Dining', color: '#0284C7' },
  { key: 'transport', label: 'Local Transport', color: '#F97316' },
  { key: 'activities', label: 'Activities & Entry', color: '#10B981' },
];

export const BudgetChart: React.FC<BudgetChartProps> = ({
  days,
  breakdown,
  budgetTarget,
  currency,
  totalDays,
}) => {
  const symbol = CURRENCIES[currency].symbol;
  const [includeStay, setIncludeStay] = useState(true);
  const [hoveredDay, setHoveredDay] = useState<number | null>(null);
  const [hoveredCategory, setHoveredCategory] = useState<keyof BudgetBreakdown | null>(null);

  const formatAmount = (amount: number) =>
    `${symbol}${Math.round(amount).toLocaleString()}`;

  const totalBreakdown =
    breakdown.accommodation +
    breakdown.food +
    breakdown.transport +
    breakdown.activities;

  const dailyStayShare = useMemo(
    () => Math.round(breakdown.accommodation / Math.max(1, totalDays)),
    [breakdown.accommodation, totalDays]
  );

  const daySeries = useMemo(() => {
    return days.map((day) => {
      let food = 0;
      let transport = 0;
      let activities = 0;
      let accommodation = includeStay ? dailyStayShare : 0;

      for (const stop of day.stops) {
        if (stop.costCategory === 'food') food += stop.estimatedCost;
        else if (stop.costCategory === 'transport') transport += stop.estimatedCost;
        else if (stop.costCategory === 'activities') activities += stop.estimatedCost;
        else if (stop.costCategory === 'accommodation' && !includeStay) {
          accommodation += stop.estimatedCost;
        }
      }

      const total = accommodation + food + transport + activities;
      return {
        dayNumber: day.dayNumber,
        label: `Day ${day.dayNumber}`,
        accommodation,
        food,
        transport,
        activities,
        total,
      };
    });
  }, [days, includeStay, dailyStayShare]);

  const dailyTarget = Math.round(budgetTarget / Math.max(1, totalDays));
  const maxBarValue = useMemo(() => {
    const highestDay = daySeries.reduce((acc, d) => Math.max(acc, d.total), 0);
    const refTarget = includeStay ? dailyTarget : Math.round((budgetTarget - breakdown.accommodation) / Math.max(1, totalDays));
    return Math.max(highestDay, Math.max(0, refTarget), 100) * 1.15;
  }, [daySeries, includeStay, dailyTarget, budgetTarget, breakdown.accommodation, totalDays]);

  const referenceTarget = includeStay
    ? dailyTarget
    : Math.max(0, Math.round((budgetTarget - breakdown.accommodation) / Math.max(1, totalDays)));

  // Donut geometry
  const radius = 56;
  const strokeWidth = 18;
  const circumference = 2 * Math.PI * radius;

  const donutSegments = useMemo(() => {
    if (totalBreakdown <= 0) return [];
    let offsetAcc = 0;
    return SERIES_META.map((meta) => {
      const value = breakdown[meta.key];
      const pct = value / totalBreakdown;
      const dashLength = pct * circumference;
      const seg = {
        ...meta,
        value,
        pct,
        dashArray: `${dashLength} ${circumference}`,
        dashOffset: -offsetAcc,
      };
      offsetAcc += dashLength;
      return seg;
    }).filter((s) => s.value > 0);
  }, [breakdown, totalBreakdown, circumference]);

  const activeDayData =
    hoveredDay !== null
      ? daySeries.find((d) => d.dayNumber === hoveredDay) ?? null
      : null;

  const activeCategoryData = hoveredCategory
    ? SERIES_META.find((m) => m.key === hoveredCategory) ?? null
    : null;

  // Bar SVG chart dimensions
  const svgHeight = 196;
  const padTop = 18;
  const padBottom = 28;
  const chartHeight = svgHeight - padTop - padBottom;
  const targetY =
    padTop + chartHeight - Math.min(1, referenceTarget / maxBarValue) * chartHeight;

  return (
    <section
      aria-label="Expense Breakdown & Daily Spend Chart"
      className="bg-white border border-[#DCE5F0] rounded-xl p-6 space-y-5 shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <h3 className="text-lg font-semibold text-[#0B1D3A] flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-[#0D9488]" />
            <span>Expense Distribution &amp; Daily Pace</span>
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Live visual comparison of daily itinerary spend against your target pace.
          </p>
        </div>

        <div className="flex items-center bg-slate-100 p-0.5 rounded-lg no-print">
          <button
            type="button"
            onClick={() => setIncludeStay(true)}
            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              includeStay
                ? 'bg-[#0F3D5E] text-white shadow-xs'
                : 'text-slate-600 hover:text-[#0B1D3A]'
            }`}
          >
            With Stay
          </button>
          <button
            type="button"
            onClick={() => setIncludeStay(false)}
            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              !includeStay
                ? 'bg-[#0F3D5E] text-white shadow-xs'
                : 'text-slate-600 hover:text-[#0B1D3A]'
            }`}
          >
            Activities &amp; Meals Only
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
        {/* Left: Daily Stacked Bar Chart */}
        <div className="md:col-span-7 space-y-3">
          <div className="flex items-center justify-between text-xs min-h-[20px]">
            {activeDayData ? (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono tabular-nums text-[#0B1D3A]">
                <span className="font-sans font-semibold text-[#0284C7]">
                  {activeDayData.label}: {formatAmount(activeDayData.total)}
                </span>
                {includeStay && activeDayData.accommodation > 0 && (
                  <span className="text-slate-600">
                    Stay {formatAmount(activeDayData.accommodation)}
                  </span>
                )}
                <span className="text-slate-600">
                  Food {formatAmount(activeDayData.food)}
                </span>
                <span className="text-slate-600">
                  Activities {formatAmount(activeDayData.activities)}
                </span>
              </div>
            ) : (
              <span className="text-slate-500">
                Daily pace target:{' '}
                <strong className="font-mono tabular-nums text-[#0B1D3A]">
                  {formatAmount(referenceTarget)}
                </strong>{' '}
                / day
              </span>
            )}
          </div>

          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${Math.max(320, daySeries.length * 72)} ${svgHeight}`}
              className="w-full h-48 overflow-visible"
              role="img"
              aria-label="Daily estimated spend stacked bar chart"
            >
              {/* Horizontal baseline & mid gridline */}
              <line
                x1={8}
                y1={padTop + chartHeight}
                x2={Math.max(320, daySeries.length * 72) - 8}
                y2={padTop + chartHeight}
                stroke="#DCE5F0"
                strokeWidth={1}
              />
              <line
                x1={8}
                y1={padTop + chartHeight / 2}
                x2={Math.max(320, daySeries.length * 72) - 8}
                y2={padTop + chartHeight / 2}
                stroke="#F1F5F9"
                strokeWidth={1}
              />

              {/* Target daily budget reference line */}
              {referenceTarget > 0 && (
                <g>
                  <line
                    x1={8}
                    y1={targetY}
                    x2={Math.max(320, daySeries.length * 72) - 8}
                    y2={targetY}
                    stroke="#EA580C"
                    strokeWidth={1.5}
                    strokeDasharray="4 4"
                  />
                  <text
                    x={Math.max(320, daySeries.length * 72) - 10}
                    y={Math.max(12, targetY - 5)}
                    textAnchor="end"
                    className="fill-[#EA580C] text-[10px] font-mono font-medium"
                  >
                    Target {formatAmount(referenceTarget)}
                  </text>
                </g>
              )}

              {/* Stacked bars */}
              {daySeries.map((day, idx) => {
                const totalWidth = Math.max(320, daySeries.length * 72);
                const slotW = (totalWidth - 24) / Math.max(1, daySeries.length);
                const barW = Math.min(38, Math.max(20, slotW * 0.52));
                const x = 12 + idx * slotW + (slotW - barW) / 2;
                const isHovered = hoveredDay === day.dayNumber;

                const segments: Array<{
                  key: keyof BudgetBreakdown;
                  val: number;
                  color: string;
                }> = [
                  { key: 'accommodation', val: day.accommodation, color: '#0F3D5E' },
                  { key: 'food', val: day.food, color: '#0284C7' },
                  { key: 'transport', val: day.transport, color: '#F97316' },
                  { key: 'activities', val: day.activities, color: '#10B981' },
                ];

                let currentBottom = padTop + chartHeight;

                return (
                  <g
                    key={day.dayNumber}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredDay(day.dayNumber)}
                    onMouseLeave={() => setHoveredDay(null)}
                  >
                    <rect
                      x={x - 6}
                      y={padTop}
                      width={barW + 12}
                      height={chartHeight}
                      rx={6}
                      fill={isHovered ? 'rgba(2, 132, 199, 0.06)' : 'transparent'}
                    />

                    {segments.map((seg) => {
                      if (seg.val <= 0) return null;
                      const h = Math.max(2, (seg.val / maxBarValue) * chartHeight);
                      const y = currentBottom - h;
                      currentBottom = y;
                      return (
                        <rect
                          key={seg.key}
                          x={x}
                          y={y}
                          width={barW}
                          height={h}
                          rx={2}
                          fill={seg.color}
                          opacity={hoveredDay !== null && !isHovered ? 0.45 : 1}
                          className="transition-opacity duration-150"
                        />
                      );
                    })}

                    {/* Value label above bar */}
                    <text
                      x={x + barW / 2}
                      y={Math.max(11, currentBottom - 5)}
                      textAnchor="middle"
                      className="fill-[#0B1D3A] text-[10px] font-mono font-medium"
                    >
                      {formatAmount(day.total)}
                    </text>

                    {/* Day X-axis label */}
                    <text
                      x={x + barW / 2}
                      y={svgHeight - 8}
                      textAnchor="middle"
                      className={`text-[11px] font-sans ${
                        isHovered ? 'fill-[#0284C7] font-semibold' : 'fill-slate-600'
                      }`}
                    >
                      {day.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* Right: Category Share Donut */}
        <div className="md:col-span-5 md:border-l md:border-slate-100 md:pl-6 flex flex-col items-center gap-4">
          <div className="relative w-40 h-40 flex items-center justify-center">
            <svg viewBox="0 0 150 150" className="w-full h-full -rotate-90">
              <circle
                cx={75}
                cy={75}
                r={radius}
                fill="none"
                stroke="#F1F5F9"
                strokeWidth={strokeWidth}
              />
              {donutSegments.map((seg) => {
                const isActive = hoveredCategory === seg.key;
                return (
                  <circle
                    key={seg.key}
                    cx={75}
                    cy={75}
                    r={radius}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth={isActive ? strokeWidth + 3 : strokeWidth}
                    strokeDasharray={seg.dashArray}
                    strokeDashoffset={seg.dashOffset}
                    opacity={
                      hoveredCategory !== null && !isActive ? 0.4 : 1
                    }
                    className="cursor-pointer transition-all duration-150"
                    onMouseEnter={() => setHoveredCategory(seg.key)}
                    onMouseLeave={() => setHoveredCategory(null)}
                  />
                );
              })}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3 pointer-events-none">
              <span className="text-[11px] font-medium text-slate-500 truncate max-w-[92px]">
                {activeCategoryData ? activeCategoryData.label : 'Total Spend'}
              </span>
              <span className="text-sm font-bold font-mono tabular-nums text-[#0B1D3A]">
                {activeCategoryData
                  ? formatAmount(breakdown[activeCategoryData.key])
                  : formatAmount(totalBreakdown)}
              </span>
              {activeCategoryData && totalBreakdown > 0 && (
                <span className="text-[10px] font-mono tabular-nums text-[#0284C7]">
                  {Math.round(
                    (breakdown[activeCategoryData.key] / totalBreakdown) * 100
                  )}
                  %
                </span>
              )}
            </div>
          </div>

          <div className="w-full space-y-1.5">
            {SERIES_META.map((meta) => {
              const val = breakdown[meta.key];
              const pct =
                totalBreakdown > 0
                  ? Math.round((val / totalBreakdown) * 100)
                  : 0;
              const isActive = hoveredCategory === meta.key;
              return (
                <div
                  key={meta.key}
                  onMouseEnter={() => setHoveredCategory(meta.key)}
                  onMouseLeave={() => setHoveredCategory(null)}
                  className={`flex items-center justify-between text-xs px-2 py-1 rounded-md transition-colors cursor-pointer ${
                    isActive ? 'bg-sky-50' : ''
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-xs shrink-0"
                      style={{ backgroundColor: meta.color }}
                    />
                    <span className="text-slate-700 truncate">{meta.label}</span>
                  </div>
                  <div className="font-mono tabular-nums text-[#0B1D3A] shrink-0">
                    {pct}%
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};
