import { ChevronDown, ChevronUp, RotateCcw } from 'lucide-react';
import type { Category } from '../../data/schema';
import { NEEDS_CHECKING, UNKNOWN } from '../../rules/text';
import type { FilterState } from '../../types';
import { feeBands, tuitionBands } from '../../utils/programs';
import { MultiSelectFilter } from './MultiSelectFilter';

const routes = [
  'Uni portal without VPD',
  'VPD + Uni own portal',
  'Uni-assist',
  'Uni-assist + VPD',
  'Uni portal + conditional uni-assist',
];

/** For programs whose rule for the student's group is not known. */
const needsChecking = { value: 'unknown', label: NEEDS_CHECKING };

const unknown = { value: 'unknown', label: UNKNOWN };

const categories: Category[] = [
  'Computer Science',
  'Artificial Intelligence and Machine Learning',
  'Data Science and Analytics',
  'Cybersecurity',
  'Software Engineering and Web',
  'Information Systems and Business Informatics',
  'Human-Computer Interaction, Media and Games',
  'Computer Engineering and Embedded Systems',
  'Robotics and Autonomous Systems',
  'Bio-, Health and Geoinformatics',
];

interface FilterPanelProps {
  filters: FilterState;
  cities: string[];
  open: boolean;
  onToggleOpen: () => void;
  onChange: (next: FilterState) => void;
  onReset: () => void;
}

export function FilterPanel({
  filters,
  cities,
  open,
  onToggleOpen,
  onChange,
  onReset,
}: FilterPanelProps) {
  const activeCount = [
    filters.category.length,
    filters.route.length,
    filters.restricted.length,
    filters.vpd.length,
    filters.exam.length,
    filters.city.length,
    filters.tuition.length,
    filters.fee.length,
    filters.ielts.length,
    filters.gre.length,
    filters.deadlineBy,
  ].filter(Boolean).length;

  const set = <K extends keyof FilterState>(key: K, value: FilterState[K]) =>
    onChange({ ...filters, [key]: value });

  const inputClass =
    'h-9 w-full rounded-lg border-2 border-[#17162E]/80 bg-white px-2.5 text-[13px] font-medium text-[#17162E] focus:border-[#6F5CEB] focus:outline-none dark:border-[#3A465C] dark:bg-[#0F131D] dark:text-[#F8FAFC] dark:focus:border-[#FACC15]';

  return (
    <section
      aria-label="Program filters"
      className="no-print rounded-2xl border-2 border-[#17162E] bg-[#E6FCF5] px-4 py-3.5 shadow-[4px_4px_0px_#17162E] dark:border-[#34D399]/60 dark:bg-[#141A24] dark:shadow-lg dark:shadow-black/30"
    >
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onToggleOpen}
          aria-expanded={open}
          className="font-editorial inline-flex items-center gap-2 text-base font-extrabold text-[#17162E] dark:text-[#6EE7B7]"
        >
          <span>Filters</span>
          {activeCount > 0 && (
            <span className="rounded-md border border-[#17162E] bg-[#FFD426] px-1.5 py-0.5 font-sans text-xs font-extrabold text-[#17162E] tabular-nums">
              {activeCount}
              <span className="sr-only"> set</span>
            </span>
          )}
          {open ? (
            <ChevronUp className="h-4 w-4 text-[#17162E] dark:text-[#6EE7B7]" />
          ) : (
            <ChevronDown className="h-4 w-4 text-[#17162E] dark:text-[#6EE7B7]" />
          )}
        </button>

        {activeCount > 0 && (
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#17162E] bg-white px-2.5 py-1 text-xs font-bold text-[#17162E] hover:bg-[#FFD426] dark:border-[#34D399]/70 dark:bg-[#0F131D] dark:text-[#6EE7B7] dark:hover:bg-[#1A2926]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Clear all filters
          </button>
        )}
      </div>

      {open && (
        <div className="mt-3 grid grid-cols-2 gap-3 border-t-2 border-[#17162E]/15 pt-3 dark:border-[#2A3347] sm:grid-cols-3 xl:grid-cols-5">
          <MultiSelectFilter
            label="Subject"
            placeholder="All subjects"
            className={inputClass}
            options={[
              ...categories.map((value) => ({ value, label: value })),
              { value: 'none', label: 'Other or related subject' },
            ]}
            value={filters.category}
            onChange={(value) => set('category', value)}
          />

          <MultiSelectFilter
            label="Application route"
            placeholder="All routes"
            className={inputClass}
            options={[...routes.map((value) => ({ value, label: value })), needsChecking]}
            value={filters.route}
            onChange={(value) => set('route', value)}
          />

          <MultiSelectFilter
            label="Admission restriction"
            placeholder="All restrictions"
            className={inputClass}
            options={[
              { value: 'No-NC', label: 'No-NC (Unrestricted)' },
              { value: 'NC', label: 'NC (Restricted)' },
              unknown,
            ]}
            value={filters.restricted}
            onChange={(value) => set('restricted', value)}
          />

          <MultiSelectFilter
            label="VPD required"
            placeholder="All VPD statuses"
            className={inputClass}
            options={[
              { value: 'No', label: 'No' },
              { value: 'Yes', label: 'Yes' },
              { value: 'Conditional', label: 'Conditional' },
              needsChecking,
            ]}
            value={filters.vpd}
            onChange={(value) => set('vpd', value)}
          />

          <MultiSelectFilter
            label="Exam / interview"
            placeholder="Any assessment"
            className={inputClass}
            options={[
              { value: 'None', label: 'None (Document review)' },
              { value: 'Interview', label: 'Interview' },
              { value: 'Written / Online test', label: 'Written / Online test' },
              { value: 'Test + Interview', label: 'Test + Interview' },
              unknown,
            ]}
            value={filters.exam}
            onChange={(value) => set('exam', value)}
          />

          <MultiSelectFilter
            label="City"
            placeholder="All cities"
            className={inputClass}
            options={cities.map((value) => ({ value, label: value }))}
            value={filters.city}
            onChange={(value) => set('city', value)}
            searchable
          />

          <MultiSelectFilter
            label="Annual tuition / fees"
            placeholder="Any tuition"
            className={inputClass}
            options={tuitionBands}
            value={filters.tuition}
            onChange={(value) => set('tuition', value)}
          />

          <MultiSelectFilter
            label="Application fee"
            placeholder="Any app fee"
            className={inputClass}
            options={feeBands}
            value={filters.fee}
            onChange={(value) => set('fee', value)}
          />

          <MultiSelectFilter
            label="IELTS requirement"
            placeholder="Any score"
            className={inputClass}
            options={[
              { value: '6', label: '6.0 or lower' },
              { value: '6.5', label: '6.5 or lower' },
              { value: '7', label: '7.0 or lower' },
              { value: 'na', label: UNKNOWN },
            ]}
            value={filters.ielts}
            onChange={(value) => set('ielts', value)}
          />

          <MultiSelectFilter
            label="GRE requirement"
            placeholder="Any requirement"
            className={inputClass}
            options={[
              { value: 'Not required', label: 'Not required' },
              { value: 'Conditional', label: 'Conditional' },
              { value: 'Required', label: 'Required' },
              unknown,
            ]}
            value={filters.gre}
            onChange={(value) => set('gre', value)}
          />

          <label className="grid gap-1 text-xs font-semibold text-[#17162E] dark:text-[#E2E8F0]">
            Known deadline on or before
            <input
              type="date"
              value={filters.deadlineBy}
              onChange={(e) => set('deadlineBy', e.target.value)}
              className={inputClass}
            />
          </label>
        </div>
      )}
    </section>
  );
}
