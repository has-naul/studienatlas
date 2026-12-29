import type { Dispatch, SetStateAction } from 'react';
import type { FilterState } from '../../types';

interface IntakeSwitchProps {
  filters: FilterState;
  setFilters: Dispatch<SetStateAction<FilterState>>;
}

export function IntakeSwitch({ filters, setFilters }: IntakeSwitchProps) {
  return (
    <div className="no-print inline-flex rounded-xl border-2 border-[#17162E] bg-[#17162E]/25 p-1 text-xs font-extrabold backdrop-blur-xs">
      {(
        [
          ['all', 'All intakes', ''],
          ['winter', 'Winter', ' (Sep/Oct)'],
          ['summer', 'Summer', ' (Mar/Apr)'],
        ] as const
      ).map(([val, label, months]) => {
        const selected = val === 'all' ? filters.intake.length === 0 : filters.intake.includes(val);
        return (
          <button
            key={val}
            type="button"
            aria-pressed={selected}
            onClick={() => setFilters((f) => ({
              ...f,
              intake: val === 'all' ? [] : selected
                ? f.intake.filter((term) => term !== val)
                : [...f.intake, val],
            }))}
            className={`rounded-lg px-2.5 py-1.5 transition-all sm:px-3.5 sm:py-2 ${
              selected
                ? 'border-2 border-[#17162E] bg-[#FFD426] text-[#17162E] shadow-[2px_2px_0px_#17162E]'
                : 'text-white hover:bg-white/15'
            }`}
          >
            {label}
            <span className="hidden whitespace-pre sm:inline">{months}</span>
          </button>
        );
      })}
    </div>
  );
}
