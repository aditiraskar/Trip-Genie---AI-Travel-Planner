import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, RotateCcw, Wallet } from 'lucide-react';
import { BudgetBreakdown, CURRENCIES, CurrencyCode } from '../types/trip';

interface BudgetCalculatorProps {
  budgetTarget: number;
  currency: CurrencyCode;
  travelers: number;
  days: number;
  breakdown: BudgetBreakdown;
  onUpdateBreakdown: (next: BudgetBreakdown) => void;
  onUpdateBudgetTarget?: (nextTarget: number) => void;
}

const CATEGORIES: Array<{
  key: keyof BudgetBreakdown;
  label: string;
  colorClass: string;
}> = [
  { key: 'accommodation', label: 'Accommodation', colorClass: 'bg-[#0F3D5E]' },
  { key: 'food', label: 'Food & Dining', colorClass: 'bg-[#0284C7]' },
  { key: 'transport', label: 'Local Transport', colorClass: 'bg-[#F97316]' },
  { key: 'activities', label: 'Activities & Entry', colorClass: 'bg-[#10B981]' },
];

export const BudgetCalculator: React.FC<BudgetCalculatorProps> = ({
  budgetTarget,
  currency,
  travelers,
  days,
  breakdown,
  onUpdateBreakdown,
  onUpdateBudgetTarget,
}) => {
  const symbol = CURRENCIES[currency].symbol;
  const [focusedKey, setFocusedKey] = useState<keyof BudgetBreakdown | 'target' | null>(null);
  const [targetDraft, setTargetDraft] = useState<string>(String(budgetTarget));
  const [drafts, setDrafts] = useState<Record<keyof BudgetBreakdown, string>>({
    accommodation: String(breakdown.accommodation),
    food: String(breakdown.food),
    transport: String(breakdown.transport),
    activities: String(breakdown.activities),
  });

  useEffect(() => {
    if (focusedKey !== 'target') {
      setTargetDraft(String(budgetTarget));
    }
  }, [budgetTarget, focusedKey]);

  useEffect(() => {
    setDrafts((prev) => ({
      accommodation: focusedKey === 'accommodation' ? prev.accommodation : String(breakdown.accommodation),
      food: focusedKey === 'food' ? prev.food : String(breakdown.food),
      transport: focusedKey === 'transport' ? prev.transport : String(breakdown.transport),
      activities: focusedKey === 'activities' ? prev.activities : String(breakdown.activities),
    }));
  }, [
    breakdown.accommodation,
    breakdown.food,
    breakdown.transport,
    breakdown.activities,
    focusedKey,
  ]);

  const totalEstimated =
    breakdown.accommodation + breakdown.food + breakdown.transport + breakdown.activities;
  const delta = budgetTarget - totalEstimated;
  const isWithinBudget = delta >= 0;
  const perPerson = Math.round(totalEstimated / Math.max(1, travelers));
  const perDay = Math.round(totalEstimated / Math.max(1, days));

  const formatAmount = (amount: number) => `${symbol}${Math.round(amount).toLocaleString()}`;

  const handleCategoryInput = (key: keyof BudgetBreakdown, raw: string) => {
    const cleaned = raw.replace(/[^0-9]/g, '');
    setDrafts((prev) => ({ ...prev, [key]: cleaned }));
    const parsed = cleaned === '' ? 0 : Math.max(0, Math.round(Number(cleaned)));
    if (Number.isFinite(parsed)) {
      onUpdateBreakdown({
        ...breakdown,
        [key]: parsed,
      });
    }
  };

  const handleTargetInput = (raw: string) => {
    const cleaned = raw.replace(/[^0-9]/g, '');
    setTargetDraft(cleaned);
    if (!onUpdateBudgetTarget) return;
    const parsed = cleaned === '' ? 0 : Math.max(1, Math.round(Number(cleaned)));
    if (Number.isFinite(parsed) && parsed > 0) {
      onUpdateBudgetTarget(parsed);
    }
  };

  const handleFitToTarget = () => {
    if (budgetTarget <= 0) return;
    if (totalEstimated <= 0) {
      onUpdateBreakdown({
        accommodation: Math.round(budgetTarget * 0.4),
        food: Math.round(budgetTarget * 0.28),
        transport: Math.round(budgetTarget * 0.17),
        activities: Math.max(
          0,
          budgetTarget -
            Math.round(budgetTarget * 0.4) -
            Math.round(budgetTarget * 0.28) -
            Math.round(budgetTarget * 0.17)
        ),
      });
      return;
    }

    const ratio = budgetTarget / totalEstimated;
    const acc = Math.round(breakdown.accommodation * ratio);
    const food = Math.round(breakdown.food * ratio);
    const trans = Math.round(breakdown.transport * ratio);
    const act = Math.max(0, budgetTarget - acc - food - trans);
    onUpdateBreakdown({
      accommodation: acc,
      food,
      transport: trans,
      activities: act,
    });
  };

  return (
    <section
      id="budget-section"
      className="bg-white border border-[#DCE5F0] rounded-xl p-6 space-y-5 shadow-xs"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h3 className="text-lg font-semibold text-[#0B1D3A] flex items-center gap-2">
            <Wallet className="w-5 h-5 text-[#0284C7]" />
            <span>Budget Estimator</span>
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Adjust any category or your total trip target below to simulate actual spend.
          </p>
        </div>

        <div className="text-right">
          <div className="text-2xl font-bold font-mono tabular-nums text-[#0B1D3A]">
            {formatAmount(totalEstimated)}
          </div>
          <div className="text-xs text-slate-500 font-mono tabular-nums">
            {formatAmount(perPerson)} / traveler · {formatAmount(perDay)} / day
          </div>
        </div>
      </div>

      {/* Explicit semantic status with icon + text (never color alone) */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-lg border text-sm ${
          isWithinBudget
            ? 'bg-emerald-50/80 border-emerald-200 text-emerald-950'
            : 'bg-amber-50 border-amber-200 text-amber-950'
        }`}
      >
        <div className="flex items-center gap-2.5 font-medium">
          {isWithinBudget ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
          )}
          <span>
            {isWithinBudget
              ? `Within target budget by ${formatAmount(delta)}`
              : `Exceeds target budget by ${formatAmount(Math.abs(delta))}`}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {onUpdateBudgetTarget ? (
            <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
              <span>Target:</span>
              <span className="inline-flex items-center bg-white border border-slate-300 rounded-md px-2 py-1 focus-within:ring-2 focus-within:ring-[#13315C]/20 focus-within:border-[#13315C]">
                <span className="font-mono text-slate-500 mr-1">{symbol}</span>
                <input
                  type="text"
                  inputMode="numeric"
                  aria-label="Total trip budget target"
                  value={targetDraft}
                  onFocus={() => setFocusedKey('target')}
                  onChange={(e) => handleTargetInput(e.target.value)}
                  onBlur={() => {
                    setFocusedKey(null);
                    setTargetDraft(String(budgetTarget));
                  }}
                  className="w-20 text-right font-mono tabular-nums text-xs text-[#0B1F3A] bg-transparent focus:outline-none"
                />
              </span>
            </label>
          ) : (
            <span className="text-xs font-mono tabular-nums">
              Target: {formatAmount(budgetTarget)}
            </span>
          )}
          {totalEstimated !== budgetTarget && (
            <button
              type="button"
              onClick={handleFitToTarget}
              className="px-2.5 py-1 text-xs font-medium bg-white border border-sky-200 text-[#0284C7] hover:bg-[#0284C7] hover:text-white rounded-md inline-flex items-center gap-1 transition-colors cursor-pointer no-print"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Fit to Target</span>
            </button>
          )}
        </div>
      </div>

      {/* Proportional allocation bar */}
      {totalEstimated > 0 && (
        <div className="h-2.5 w-full rounded-full overflow-hidden flex bg-slate-100">
          {CATEGORIES.map(({ key, colorClass }) => {
            const pct = (breakdown[key] / totalEstimated) * 100;
            if (pct <= 0) return null;
            return (
              <div
                key={key}
                style={{ width: `${pct}%` }}
                className={`${colorClass} transition-all`}
              />
            );
          })}
        </div>
      )}

      {/* Itemized editable table */}
      <div className="divide-y divide-slate-100">
        {CATEGORIES.map(({ key, label, colorClass }) => {
          const val = breakdown[key];
          const pct = totalEstimated > 0 ? Math.round((val / totalEstimated) * 100) : 0;
          return (
            <div
              key={key}
              className="py-3 flex flex-wrap items-center justify-between gap-4"
            >
              <div className="flex items-center gap-2.5 min-w-[160px]">
                <span className={`w-2.5 h-2.5 rounded-xs ${colorClass} shrink-0`} />
                <span className="text-sm font-medium text-slate-800">{label}</span>
                <span className="text-xs font-mono tabular-nums text-slate-400">
                  {pct}%
                </span>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs font-mono text-slate-500">{symbol}</span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={drafts[key]}
                  aria-label={`${label} cost`}
                  onFocus={() => setFocusedKey(key)}
                  onChange={(e) => handleCategoryInput(key, e.target.value)}
                  onBlur={() => {
                    setFocusedKey(null);
                    setDrafts((prev) => ({
                      ...prev,
                      [key]: String(breakdown[key]),
                    }));
                  }}
                  className="w-28 px-2.5 py-1.5 text-right text-sm font-mono tabular-nums text-slate-900 bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#13315C]/20 focus:border-[#13315C]"
                />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
