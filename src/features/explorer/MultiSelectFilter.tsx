import { ChevronDown } from 'lucide-react';
import { useRef, useState } from 'react';
import { normalizeSearch } from '../../utils/programs';

interface MultiSelectFilterProps {
  label: string;
  placeholder: string;
  className: string;
  options: { value: string; label: string }[];
  value: string[];
  onChange: (value: string[]) => void;
  searchable?: boolean;
}

export function MultiSelectFilter({
  label,
  placeholder,
  className,
  options,
  value,
  onChange,
  searchable,
}: MultiSelectFilterProps) {
  const [search, setSearch] = useState('');
  const disclosure = useRef<HTMLDetailsElement>(null);
  const query = normalizeSearch(search.trim());
  const shownOptions = query
    ? options.filter((option) => normalizeSearch(option.label).includes(query))
    : options;
  const selected = new Set(value);
  const singleLabel = options.find((option) => option.value === value[0])?.label ?? value[0];

  return (
    <div className="grid gap-1 text-xs font-semibold text-[#17162E] dark:text-[#E2E8F0]">
      <span>{label}</span>
      <details
        ref={disclosure}
        name="program-multi-filters"
        className="relative min-w-0"
        onBlur={(event) => {
          if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) {
            event.currentTarget.open = false;
          }
        }}
        onKeyDown={(event) => {
          const details = disclosure.current;
          if (event.key === 'Escape' && details?.open) {
            event.stopPropagation();
            details.open = false;
            details.querySelector('summary')?.focus();
          }
        }}
        onToggle={(event) => {
          if (!event.currentTarget.open) setSearch('');
        }}
      >
        <summary
          aria-label={`${label}: ${value.length ? `${value.length} selected` : placeholder}`}
          className={`${className} flex cursor-pointer list-none items-center justify-between gap-1 [&::-webkit-details-marker]:hidden`}
        >
          <span className="truncate">{value.length === 0 ? placeholder : value.length === 1 ? singleLabel : `${value.length} selected`}</span>
          <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
        </summary>
        <div className="absolute inset-x-0 top-full z-20 mt-1 rounded-lg border border-[#17162E]/40 bg-white p-2 shadow-lg dark:border-[#3A465C] dark:bg-[#0F131D]">
          {searchable && (
            <input
              type="search"
              aria-label={`Search ${label.toLowerCase()} options`}
              placeholder="Find a city"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className={`${className} mb-1`}
            />
          )}
          <div className="max-h-48 overflow-y-auto">
            {shownOptions.map((option) => (
              <label key={option.value} className="flex cursor-pointer items-start gap-2 rounded px-2 py-1.5 hover:bg-[#E6FCF5] dark:hover:bg-[#1C2336]">
                <input
                  type="checkbox"
                  className="mt-0.5"
                  checked={selected.has(option.value)}
                  onChange={(event) => onChange(event.target.checked
                    ? [...value, option.value]
                    : value.filter((item) => item !== option.value))}
                />
                {option.label}
              </label>
            ))}
            {shownOptions.length === 0 && <p className="px-2 py-1.5">No cities match.</p>}
          </div>
          {value.length > 0 && (
            <button type="button" onClick={() => {
              disclosure.current?.querySelector('summary')?.focus();
              onChange([]);
            }} className="mt-1 px-2 py-1 font-semibold underline">
              Clear selection
            </button>
          )}
        </div>
      </details>
    </div>
  );
}
