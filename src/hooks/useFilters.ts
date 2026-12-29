import { useEffect, useState } from 'react';
import type { ActiveTab, FilterState } from '../types';
import { CATEGORIES, tuitionBands } from '../utils/programs';
import { linkedProgramId } from '../utils/programLink';

export const DEFAULT_FILTERS: FilterState = {
  query: '',
  showClosed: false,
  category: [],
  intake: [],
  route: [],
  restricted: [],
  vpd: [],
  exam: [],
  city: [],
  tuition: [],
  fee: [],
  ielts: [],
  gre: [],
  deadlineBy: '',
};

const isDate = (value: string | null) =>
{
  const time = Date.parse(value ?? '');
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === value;
};

function readInitialFilters(): FilterState {
  const p = new URLSearchParams(window.location.search);
  const intake = p.getAll('intake').filter((value) => value === 'winter' || value === 'summer');
  const legacyTuition = p.get('tuition');
  const selectedBands = p.getAll('tuitionBand');
  const tuition = tuitionBands.filter(({ value, upper }) =>
    selectedBands.length > 0
      ? selectedBands.includes(value)
      : legacyTuition != null && legacyTuition !== '' && upper <= Number(legacyTuition)
  ).map(({ value }) => value);
  return {
    query: p.get('q') ?? '',
    showClosed: p.get('closed') === 'show',
    category: [...new Set(p.getAll('category').filter((c) => c === 'none' || CATEGORIES.some((known) => known === c)))],
    intake: [...new Set(intake)],
    route: [...new Set(p.getAll('route').filter(Boolean))],
    restricted: [...new Set(p.getAll('restricted').filter(Boolean))],
    vpd: [...new Set(p.getAll('vpd').filter(Boolean))],
    exam: [...new Set(p.getAll('exam').filter(Boolean))],
    city: [...new Set(p.getAll('city').filter(Boolean))],
    tuition,
    fee: [...new Set(p.getAll('fee').filter(Boolean))],
    ielts: [...new Set(p.getAll('ielts').filter(Boolean))],
    gre: [...new Set(p.getAll('gre').filter(Boolean))],
    deadlineBy: isDate(p.get('deadline')) ? p.get('deadline')! : '',
  };
}

/** The filters, kept in step with the page address so a view can be shared. */
export function useFilters(tab: ActiveTab) {
  const [filters, setFilters] = useState<FilterState>(readInitialFilters);

  // Sync shareable URL query params
  useEffect(() => {
    const writeAddress = () => {
      const program = linkedProgramId();
      const url = new URL(window.location.href);
      url.search = '';
      if (filters.query) url.searchParams.set('q', filters.query);
      for (const value of filters.intake) url.searchParams.append('intake', value);
      for (const value of filters.route) url.searchParams.append('route', value);
      for (const value of filters.restricted) url.searchParams.append('restricted', value);
      for (const value of filters.vpd) url.searchParams.append('vpd', value);
      for (const value of filters.exam) url.searchParams.append('exam', value);
      for (const value of filters.city) url.searchParams.append('city', value);
      for (const value of filters.tuition) url.searchParams.append('tuitionBand', value);
      for (const value of filters.fee) url.searchParams.append('fee', value);
      for (const value of filters.ielts) url.searchParams.append('ielts', value);
      for (const value of filters.gre) url.searchParams.append('gre', value);
      if (filters.deadlineBy) url.searchParams.set('deadline', filters.deadlineBy);
      for (const value of filters.category) url.searchParams.append('category', value);
      if (filters.showClosed) url.searchParams.set('closed', 'show');
      if (program) url.searchParams.set('program', program);
      url.hash = tab === 'explorer' ? '' : tab;
      window.history.replaceState(window.history.state, '', url);
    };
    writeAddress();
    // Back and Forward only open and close a program. The filters stay as they are now.
    window.addEventListener('popstate', writeAddress);
    return () => window.removeEventListener('popstate', writeAddress);
  }, [filters, tab]);

  return { filters, setFilters };
}
