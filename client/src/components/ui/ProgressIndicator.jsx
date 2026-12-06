import React from 'react';
import { Check } from 'lucide-react';

export function ProgressIndicator({
  value = 0,
  max = 100,
  label,
  showPercentage = true,
  steps,
  currentStep = 0,
  className = '',
}) {
  if (Array.isArray(steps) && steps.length > 0) {
    return (
      <nav aria-label="Progress steps" className={className}>
        <ol className="flex flex-wrap items-center gap-3 sm:gap-4">
          {steps.map((step, index) => {
            const isCompleted = index < currentStep;
            const isCurrent = index === currentStep;
            return (
              <li key={step} className="flex items-center gap-2 text-xs sm:text-sm">
                <span
                  aria-current={isCurrent ? 'step' : undefined}
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-semibold transition-colors ${
                    isCompleted
                      ? 'border-tce-secondary bg-tce-secondary text-white'
                      : isCurrent
                        ? 'border-tce-primary bg-tce-primary text-white'
                        : 'border-slate-300 bg-white text-slate-500'
                  }`}
                >
                  {isCompleted ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : index + 1}
                </span>
                <span
                  className={
                    isCurrent
                      ? 'font-semibold text-tce-primary'
                      : isCompleted
                        ? 'font-medium text-tce-secondary'
                        : 'text-slate-500'
                  }
                >
                  {step}
                </span>
              </li>
            );
          })}
        </ol>
      </nav>
    );
  }

  const safeMax = max > 0 ? max : 100;
  const pct = Math.min(100, Math.max(0, Math.round((value / safeMax) * 100)));

  return (
    <div className={className}>
      {(label || showPercentage) && (
        <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-tce-text">
          <span>{label || 'Progress'}</span>
          {showPercentage && <span className="text-tce-primary">{pct}%</span>}
        </div>
      )}
      <div
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label || 'Completion progress'}
        className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200"
      >
        <div
          className="h-full rounded-full bg-tce-secondary transition-all duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
