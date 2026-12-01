import {
  AlertTriangle,
  Bookmark,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Compass,
  Download,
  FileJson,
  Flag,
  LayoutGrid,
  Menu,
  Moon,
  Plus,
  Printer,
  Search,
  Sparkles,
  Sun,
  Table2,
  Upload,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CompareModal } from './components/CompareModal';
import { DeadlineCalendar } from './components/DeadlineCalendar';
import { DetailDrawer } from './components/DetailDrawer';
import { FilterPanel } from './components/FilterPanel';
import { ProfileBar } from './components/ProfileBar';
import { ProgramCards } from './components/ProgramCards';
import {
  ALL_TOGGLEABLE_COLUMNS,
  ProgramTable,
  type ToggleableColumnId,
} from './components/ProgramTable';
import { ReportIssueModal } from './components/ReportIssueModal';
import { RequirementsModal } from './components/RequirementsModal';
import { SuggestProgramModal } from './components/SuggestProgramModal';
import type { ActiveTab, FilterState, Program, SortKey, StudentProfile } from './types';
import { exportBackupJSON, exportProgramsCSV } from './utils/export';
import {
  basePrograms,
  deadlineFilterStatus,
  evaluateEligibility,
  filterPrograms,
  hasActiveProfile,
  sortPrograms,
  tuitionBands,
} from './utils/programs';

const STORAGE_PREFIX = 'studienatlas-react:';

function readLS<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeLS(key: string, value: unknown) {
  try {
    localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(value));
  } catch {
    // ignore quota errors
  }
}

const DEFAULT_FILTERS: FilterState = {
  query: '',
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

const DEFAULT_PROFILE: StudentProfile = {
  germanGpa: '',
  ielts: '',
  hasGre: 'any',
  maxTuition: '',
  intake: 'all',
  preferNoNc: false,
  preferNoVpd: false,
  eligibleOnly: false,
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
    deadlineBy: p.get('deadline') ?? '',
  };
}

export default function App() {
  const [dark, setDark] = useState<boolean>(() =>
    readLS<boolean>(
      'dark',
      window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false
    )
  );
  const [tab, setTab] = useState<ActiveTab>(() => {
    const h = window.location.hash.slice(1);
    return h === 'shortlist' || h === 'calendar' ? h : 'explorer';
  });
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [filtersOpen, setFiltersOpen] = useState(true);
  const [profileOpen, setProfileOpen] = useState(true);

  const [filters, setFilters] = useState<FilterState>(readInitialFilters);
  const [profile, setProfile] = useState<StudentProfile>(() =>
    readLS<StudentProfile>('profile', DEFAULT_PROFILE)
  );
  const [sortKey, setSortKey] = useState<SortKey>('university');
  const [sortDir, setSortDir] = useState<1 | -1>(1);
  const [pageSize, setPageSize] = useState<number>(() => readLS<number>('pageSize', 25));
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [hiddenColumnIds, setHiddenColumnIds] = useState<ToggleableColumnId[]>(() =>
    readLS<ToggleableColumnId[]>('hiddenColumns', [])
  );
  const [columnsMenuOpen, setColumnsMenuOpen] = useState(false);
  const [actionsMenuOpen, setActionsMenuOpen] = useState(false);
  const columnsMenuRef = useRef<HTMLDivElement>(null);
  const actionsMenuRef = useRef<HTMLDivElement>(null);
  const resultsTopRef = useRef<HTMLDivElement>(null);

  const [shortlistIds, setShortlistIds] = useState<string[]>(() =>
    readLS<string[]>('shortlist', [])
  );
  const [notes, setNotes] = useState<Record<string, string>>(() =>
    readLS<Record<string, string>>('notes', {})
  );

  const [selectedProgramId, setSelectedProgramId] = useState<string | null>(null);
  const [requirementsProgramId, setRequirementsProgramId] = useState<string | null>(null);
  const [compareIds, setCompareIds] = useState<Set<string>>(new Set());
  const [showCompare, setShowCompare] = useState(false);
  const [suggestTarget, setSuggestTarget] = useState<Program | null | undefined>(undefined);
  const [showReportModal, setShowReportModal] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const showToast = (msg: string) => {
    setToast(msg);
  };

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    writeLS('dark', dark);
  }, [dark]);

  useEffect(() => writeLS('shortlist', shortlistIds), [shortlistIds]);
  useEffect(() => writeLS('notes', notes), [notes]);
  useEffect(() => writeLS('profile', profile), [profile]);
  useEffect(() => writeLS('pageSize', pageSize), [pageSize]);
  useEffect(() => writeLS('hiddenColumns', hiddenColumnIds), [hiddenColumnIds]);

  useEffect(() => {
    if (!columnsMenuOpen && !actionsMenuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (columnsMenuRef.current && !columnsMenuRef.current.contains(e.target as Node)) {
        setColumnsMenuOpen(false);
      }
      if (actionsMenuRef.current && !actionsMenuRef.current.contains(e.target as Node)) {
        setActionsMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [columnsMenuOpen, actionsMenuOpen]);

  // Reset to page 1 whenever filters, profile, tab, sort, or page size change
  useEffect(() => {
    setCurrentPage(1);
  }, [filters, profile, tab, sortKey, sortDir, pageSize]);

  // Sync shareable URL query params
  useEffect(() => {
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
    url.hash = tab === 'explorer' ? '' : tab;
    window.history.replaceState(null, '', url);
  }, [filters, tab]);

  const allPrograms = basePrograms;

  const programById = useMemo(
    () => new Map(allPrograms.map((p) => [p.id, p])),
    [allPrograms]
  );

  const cities = useMemo(
    () => [...new Set(allPrograms.map((p) => p.city).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
    [allPrograms]
  );

  const shortlistSet = useMemo(() => new Set(shortlistIds), [shortlistIds]);
  const hiddenColumnSet = useMemo(() => new Set(hiddenColumnIds), [hiddenColumnIds]);

  const toggleColumn = (id: ToggleableColumnId) => {
    setHiddenColumnIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const scopedPrograms = useMemo(
    () => (tab === 'shortlist' ? allPrograms.filter((p) => shortlistSet.has(p.id)) : allPrograms),
    [allPrograms, shortlistSet, tab]
  );

  const filtered = useMemo(
    () => filterPrograms(scopedPrograms, filters, profile),
    [scopedPrograms, filters, profile]
  );

  const { sorted, confirmationCount } = useMemo(() => {
    const ordered = sortPrograms(filtered, sortKey, sortDir, profile);
    if (!filters.deadlineBy) return { sorted: ordered, confirmationCount: 0 };

    const matches: Program[] = [];
    const needsConfirmation: Program[] = [];
    for (const program of ordered) {
      const group = deadlineFilterStatus(program, filters, profile) === 'check'
        ? needsConfirmation
        : matches;
      group.push(program);
    }
    return {
      sorted: [...matches, ...needsConfirmation],
      confirmationCount: needsConfirmation.length,
    };
  }, [filtered, sortKey, sortDir, filters, profile]);

  const totalPages = pageSize === 0 ? 1 : Math.max(1, Math.ceil(sorted.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const pageStart = pageSize === 0 ? 0 : (safePage - 1) * pageSize;
  const paginated = pageSize === 0 ? sorted : sorted.slice(pageStart, pageStart + pageSize);
  const matchCount = sorted.length - confirmationCount;
  const pageMatchCount = Math.max(0, matchCount - pageStart);
  const resultGroups = [
    { key: 'matches', programs: paginated.slice(0, pageMatchCount), needsConfirmation: false },
    { key: 'confirmation', programs: paginated.slice(pageMatchCount), needsConfirmation: true },
  ];

  const rangeStart = sorted.length === 0 ? 0 : pageSize === 0 ? 1 : (safePage - 1) * pageSize + 1;
  const rangeEnd = pageSize === 0 ? sorted.length : Math.min(safePage * pageSize, sorted.length);

  const goToPage = (p: number) => {
    const next = Math.max(1, Math.min(totalPages, p));
    setCurrentPage(next);
    resultsTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const pageNumbers = useMemo(() => {
    const pages: Array<number | 'ellipsis'> = [];
    if (totalPages <= 7) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
    } else {
      pages.push(1);
      if (safePage > 3) pages.push('ellipsis');
      const start = Math.max(2, safePage - 1);
      const end = Math.min(totalPages - 1, safePage + 1);
      for (let i = start; i <= end; i++) pages.push(i);
      if (safePage < totalPages - 2) pages.push('ellipsis');
      pages.push(totalPages);
    }
    return pages;
  }, [totalPages, safePage]);

  const profileStats = useMemo(() => {
    if (!hasActiveProfile(profile)) {
      return { eligible: 0, check: 0 };
    }
    let eligible = 0;
    let check = 0;
    for (const p of scopedPrograms) {
      const r = evaluateEligibility(p, profile);
      if (r.status === 'eligible') eligible++;
      else if (r.status === 'check') check++;
    }
    return { eligible, check };
  }, [scopedPrograms, profile]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 1 ? -1 : 1));
    } else {
      setSortKey(key);
      setSortDir(1);
    }
  };

  const toggleShortlist = (id: string) => {
    setShortlistIds((prev) => {
      const exists = prev.includes(id);
      if (exists) {
        setCompareIds((c) => {
          const next = new Set(c);
          next.delete(id);
          return next;
        });
        showToast('Removed from shortlist');
        return prev.filter((x) => x !== id);
      }
      showToast('Added to shortlist');
      return [...prev, id];
    });
  };

  const toggleCompare = (id: string) => {
    setCompareIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (Array.isArray(parsed.shortlist)) setShortlistIds(parsed.shortlist);
        if (parsed.notes && typeof parsed.notes === 'object') setNotes(parsed.notes);
        showToast('Backup restored successfully');
      } catch {
        showToast('Invalid backup JSON file');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const selectedProgram = selectedProgramId ? programById.get(selectedProgramId) ?? null : null;
  const requirementsProgram = requirementsProgramId
    ? programById.get(requirementsProgramId) ?? null
    : null;
  const compareList = [...compareIds]
    .map((id) => programById.get(id))
    .filter((p): p is Program => Boolean(p));

  const freeCount = sorted.filter((p) => p.tuition === 0).length;
  const noNcCount = sorted.filter((p) => p.restricted === 'No-NC').length;
  const noVpdCount = sorted.filter((p) => p.vpd_required === 'No').length;

  return (
    <div className="min-h-screen">
      {/* Sticky full-width header with progressive collapse:
          1280px+: full 1-row
          900–1279px: right actions collapse into hamburger menu (still 1-row)
          640–899px: brand wordmark hides, keeps logo icon + all 3 nav buttons (still 1-row)
          <640px: nav buttons move to row 2 */}
      <header className="no-print sticky top-0 z-30 border-b-2 border-[#17162E] bg-white/95 backdrop-blur dark:border-[#7666EE] dark:bg-[#141328]/95">
        <div className="mx-auto flex h-16 w-full items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3 sm:gap-4 lg:gap-5">
            <a
              href="./"
              aria-label="Studienatlas home"
              className="flex shrink-0 items-center gap-2.5 text-left"
            >
              <span className="grid h-9 w-9 shrink-0 grid-cols-3 items-end gap-[2px] rounded-xl border-2 border-[#17162E] bg-[#7666EE] p-1.5 shadow-[2px_2px_0px_#17162E] dark:border-[#FFD426] dark:shadow-[2px_2px_0px_#FFD426]">
                <i className="block h-[55%] rounded-[2px] bg-[#FFD426]" />
                <i className="block h-[78%] rounded-[2px] bg-white" />
                <i className="block h-full rounded-[2px] bg-[#2EE5B0]" />
              </span>
              <span className="hidden whitespace-nowrap min-[900px]:block">
                <span className="font-editorial block text-xl font-extrabold leading-none tracking-tight text-[#17162E] dark:text-[#F4F3FF]">
                  Studienatlas
                </span>
                <span className="block text-[11px] font-bold text-[#6F5CEB] dark:text-[#FFD426]">
                  German CS &amp; Tech Master’s
                </span>
              </span>
            </a>

            <nav aria-label="Primary navigation" className="hidden items-center gap-2 sm:flex">
              <button
                type="button"
                onClick={() => setTab('explorer')}
                className={`inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition-all lg:px-3.5 lg:py-2 lg:text-sm ${
                  tab === 'explorer'
                    ? 'border-2 border-[#17162E] bg-[#FFD426] text-[#17162E] shadow-[2px_2px_0px_#17162E]'
                    : 'border-2 border-[#FFD426] bg-white text-[#17162E] shadow-[2px_2px_0px_#FFD426] hover:bg-[#FFF9D6] dark:bg-[#1C1A36] dark:text-[#F4F3FF] dark:hover:bg-[#2A2650]'
                }`}
              >
                <Compass className="h-4 w-4 shrink-0" />
                Explorer
              </button>

              <button
                type="button"
                onClick={() => setTab('shortlist')}
                className={`inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition-all lg:px-3.5 lg:py-2 lg:text-sm ${
                  tab === 'shortlist'
                    ? 'border-2 border-[#17162E] bg-[#FFD426] text-[#17162E] shadow-[2px_2px_0px_#17162E]'
                    : 'border-2 border-[#FFD426] bg-white text-[#17162E] shadow-[2px_2px_0px_#FFD426] hover:bg-[#FFF9D6] dark:bg-[#1C1A36] dark:text-[#F4F3FF] dark:hover:bg-[#2A2650]'
                }`}
              >
                <Bookmark className="h-4 w-4 shrink-0" />
                Shortlist
                <span className="rounded-md border border-[#17162E] bg-[#7666EE] px-1.5 py-0.5 text-[11px] font-extrabold text-white tabular-nums">
                  {shortlistIds.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setTab('calendar')}
                className={`inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition-all lg:px-3.5 lg:py-2 lg:text-sm ${
                  tab === 'calendar'
                    ? 'border-2 border-[#17162E] bg-[#FFD426] text-[#17162E] shadow-[2px_2px_0px_#17162E]'
                    : 'border-2 border-[#FFD426] bg-white text-[#17162E] shadow-[2px_2px_0px_#FFD426] hover:bg-[#FFF9D6] dark:bg-[#1C1A36] dark:text-[#F4F3FF] dark:hover:bg-[#2A2650]'
                }`}
              >
                <Calendar className="h-4 w-4 shrink-0" />
                Deadline calendar
              </button>
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {/* Full right-side action buttons on wide desktop (>= 1280px) */}
            <div className="hidden items-center gap-2 xl:flex">
              <button
                type="button"
                onClick={() => setSuggestTarget(null)}
                className="inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-xl border-2 border-[#17162E] bg-[#2EE5B0] px-3 py-2 text-xs font-extrabold text-[#17162E] shadow-[2px_2px_0px_#17162E] transition-transform hover:-translate-y-0.5 active:translate-y-0"
              >
                <Plus className="h-4 w-4 shrink-0" />
                <span>Suggest program</span>
              </button>

              <button
                type="button"
                onClick={() => setShowReportModal(true)}
                className="inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-xl border-2 border-[#17162E] bg-white px-3 py-2 text-xs font-extrabold text-[#17162E] shadow-[2px_2px_0px_#17162E] transition-transform hover:-translate-y-0.5 hover:bg-[#FFF0F0] active:translate-y-0 dark:border-[#FF7A7E] dark:bg-[#1C1A36] dark:text-[#F8FAFC] dark:shadow-[2px_2px_0px_#FF7A7E]"
              >
                <Flag className="h-3.5 w-3.5 shrink-0 text-[#E5484D] dark:text-[#FF7A7E]" />
                <span>Report issue</span>
              </button>
            </div>

            {/* Collapsed hamburger menu for right-side actions (< 1280px) */}
            <div ref={actionsMenuRef} className="relative xl:hidden">
              <button
                type="button"
                onClick={() => setActionsMenuOpen((o) => !o)}
                aria-expanded={actionsMenuOpen}
                aria-label="Open actions menu (Suggest program & Report issue)"
                className="inline-flex shrink-0 items-center justify-center rounded-xl border-2 border-[#17162E] bg-[#2EE5B0] p-2 text-[#17162E] shadow-[2px_2px_0px_#17162E] hover:bg-[#23D4A0]"
              >
                <Menu className="h-4 w-4" />
              </button>

              {actionsMenuOpen && (
                <div className="absolute right-0 z-50 mt-2 w-56 rounded-xl border-2 border-[#17162E] bg-white p-2 shadow-[4px_4px_0px_#17162E] dark:border-[#3B3870] dark:bg-[#141824] dark:shadow-xl dark:shadow-black/50">
                  <button
                    type="button"
                    onClick={() => {
                      setActionsMenuOpen(false);
                      setSuggestTarget(null);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-xs font-extrabold text-[#17162E] hover:bg-[#E6FCF5] dark:text-[#F8FAFC] dark:hover:bg-[#1C2336]"
                  >
                    <Plus className="h-4 w-4 text-[#2BB896]" />
                    <span>Suggest a program</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActionsMenuOpen(false);
                      setShowReportModal(true);
                    }}
                    className="mt-1 flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-xs font-extrabold text-[#17162E] hover:bg-[#FFF0F0] dark:text-[#F8FAFC] dark:hover:bg-[#1C2336]"
                  >
                    <Flag className="h-4 w-4 text-[#E5484D] dark:text-[#FF7A7E]" />
                    <span>Report issue / feedback</span>
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setDark((d) => !d)}
              aria-label="Toggle dark mode"
              className="shrink-0 rounded-xl border-2 border-[#17162E] bg-white p-2 text-[#17162E] shadow-[2px_2px_0px_#17162E] hover:bg-[#FFD426] dark:border-[#FFD426] dark:bg-[#1E1C38] dark:text-[#FFD426] dark:shadow-[2px_2px_0px_#FFD426]"
            >
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Fallback second nav row ONLY when screen is too narrow (< 640px) */}
        <div className="flex items-center gap-2 border-t border-[#E7E4F5] px-4 py-2 dark:border-[#262442] sm:hidden">
          <button
            type="button"
            onClick={() => setTab('explorer')}
            className={`inline-flex flex-1 justify-center whitespace-nowrap items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-bold ${
              tab === 'explorer'
                ? 'border-2 border-[#17162E] bg-[#FFD426] text-[#17162E] shadow-[2px_2px_0px_#17162E]'
                : 'border-2 border-[#FFD426] bg-white text-[#17162E] dark:bg-[#1C1A36] dark:text-[#F4F3FF]'
            }`}
          >
            <Compass className="h-3.5 w-3.5 shrink-0" />
            Explorer
          </button>

          <button
            type="button"
            onClick={() => setTab('shortlist')}
            className={`inline-flex flex-1 justify-center whitespace-nowrap items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-bold ${
              tab === 'shortlist'
                ? 'border-2 border-[#17162E] bg-[#FFD426] text-[#17162E] shadow-[2px_2px_0px_#17162E]'
                : 'border-2 border-[#FFD426] bg-white text-[#17162E] dark:bg-[#1C1A36] dark:text-[#F4F3FF]'
            }`}
          >
            <Bookmark className="h-3.5 w-3.5 shrink-0" />
            Shortlist
            <span className="rounded bg-[#7666EE] px-1 text-[10px] font-extrabold text-white tabular-nums">
              {shortlistIds.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setTab('calendar')}
            className={`inline-flex flex-1 justify-center whitespace-nowrap items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-bold ${
              tab === 'calendar'
                ? 'border-2 border-[#17162E] bg-[#FFD426] text-[#17162E] shadow-[2px_2px_0px_#17162E]'
                : 'border-2 border-[#FFD426] bg-white text-[#17162E] dark:bg-[#1C1A36] dark:text-[#F4F3FF]'
            }`}
          >
            <Calendar className="h-3.5 w-3.5 shrink-0" />
            Deadlines
          </button>
        </div>
      </header>

      {/* Main full-width workspace */}
      <main className="mx-auto w-full px-4 py-5 sm:px-6 lg:px-8">
        {/* Vibrant HeyStudium-inspired Color-Blocked Hero Banner with built-in Disclaimer */}
        <section className="relative mb-5 overflow-hidden rounded-3xl border-2 border-[#17162E] bg-[#6D5CE7] px-6 py-6 text-white shadow-[6px_6px_0px_#17162E] dark:border-[#4E46A8] dark:bg-[#2B2273] dark:shadow-xl dark:shadow-black/40 sm:px-8">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-10 -top-10 h-52 w-52 rounded-full border-2 border-[#17162E]/20 bg-[#FFD426]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-14 right-36 h-36 w-36 rounded-full border-2 border-[#17162E]/20 bg-[#2EE5B0]"
          />

          <div className="relative flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-3xl">
              <div className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#17162E] bg-[#FFD426] px-3 py-1 text-xs font-extrabold text-[#17162E] shadow-[2px_2px_0px_#17162E]">
                <Sparkles className="h-3.5 w-3.5" />
                <span>{allPrograms.length} German CS &amp; Tech Master’s · All in one view</span>
              </div>
              <h1 className="font-editorial mt-3 text-4xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-[3.2rem] lg:leading-[1.03]">
                {tab === 'explorer' ? (
                  <>
                    Which German Master’s is{' '}
                    <span className="inline-block -rotate-1 rounded-xl border-2 border-[#17162E] bg-[#FFD426] px-2.5 py-0.5 text-[#17162E] shadow-[3px_3px_0px_#17162E]">
                      right for you?
                    </span>
                  </>
                ) : tab === 'shortlist' ? (
                  'Your Shortlisted Programs'
                ) : (
                  'Application Deadline Calendar'
                )}
              </h1>
              <p className="mt-2.5 max-w-2xl text-sm font-medium text-white/95 sm:text-base">
                {tab === 'explorer'
                  ? 'Deadlines, portals, VPD, NC status, minimum GPA, subject ECTS, exam/interviews, fees, and 2027 QS/THE rankings — side by side on a single screen.'
                  : tab === 'shortlist'
                    ? 'Compare your shortlisted programs side by side, keep personal notes, and export to CSV, PDF, or JSON.'
                    : 'Every application cutoff in chronological order so you know what is still open.'}
              </p>
            </div>

            {tab === 'explorer' && (
              <div className="no-print inline-flex rounded-xl border-2 border-[#17162E] bg-[#17162E]/25 p-1 text-xs font-extrabold backdrop-blur-xs">
                {(
                  [
                    ['all', 'All intakes'],
                    ['winter', 'Winter (Sep/Oct)'],
                    ['summer', 'Summer (Mar/Apr)'],
                  ] as const
                ).map(([val, label]) => {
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
                      className={`rounded-lg px-3.5 py-2 transition-all ${
                        selected
                          ? 'border-2 border-[#17162E] bg-[#FFD426] text-[#17162E] shadow-[2px_2px_0px_#17162E]'
                          : 'text-white hover:bg-white/15'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Built-in Accuracy Disclaimer Bar */}
          <div className="relative mt-4 flex items-start gap-2.5 rounded-xl border-2 border-[#17162E]/30 bg-[#17162E]/30 px-4 py-2.5 text-xs text-white backdrop-blur-xs sm:items-center">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#FFD426] sm:mt-0" />
            <p className="leading-snug">
              <strong className="font-extrabold text-[#FFD426]">Please double-check before applying:</strong>{' '}
              Admissions data (deadlines, VPD, NC status, minimum GPA, ECTS, and tuition) is compiled from DAAD and university pages for quick shortlisting, but universities update rules every semester. Always verify final details on the official university webpage.
            </p>
          </div>
        </section>

        {tab === 'calendar' ? (
          <DeadlineCalendar
            programs={allPrograms}
            shortlist={shortlistSet}
            onToggleShortlist={toggleShortlist}
            onSelectProgram={(p) => setSelectedProgramId(p.id)}
          />
        ) : (
          <>
            <ProfileBar
              profile={profile}
              onChange={setProfile}
              eligibleCount={profileStats.eligible}
              checkCount={profileStats.check}
              totalCount={scopedPrograms.length}
              open={profileOpen}
              onToggleOpen={() => setProfileOpen((o) => !o)}
            />

            <FilterPanel
              filters={filters}
              cities={cities}
              open={filtersOpen}
              onToggleOpen={() => setFiltersOpen((o) => !o)}
              onChange={setFilters}
              onReset={() => setFilters({ ...DEFAULT_FILTERS, intake: filters.intake })}
            />

            {/* Search, View Toggle, Page Size & Export Toolbar */}
            <div ref={resultsTopRef} className="no-print mt-4 mb-3 flex flex-wrap items-center justify-between gap-3 scroll-mt-20">
              <div className="relative min-w-[260px] flex-1 max-w-xl">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#526075]" />
                <input
                  type="search"
                  value={filters.query}
                  onChange={(e) => setFilters((f) => ({ ...f, query: e.target.value }))}
                  placeholder="Search university, course, portal (TUMonline, campo, RWTHonline), city…"
                  className="h-10 w-full rounded-lg border border-[#D8DFE9] bg-white pl-9 pr-3 text-sm text-[#101828] focus:border-[#1E40AF] focus:outline-none dark:border-[#2A3950] dark:bg-[#151F2E] dark:text-[#EEF2F7]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#17162E] bg-white px-2.5 py-1.5 text-xs font-bold text-[#17162E] dark:border-[#7666EE] dark:bg-[#16152B] dark:text-[#F4F3FF]">
                  <span>Show</span>
                  <select
                    aria-label="Programs per page"
                    value={pageSize}
                    onChange={(e) => setPageSize(Number(e.target.value))}
                    className="bg-transparent font-extrabold text-[#5B4CE6] focus:outline-none dark:text-[#FFD426]"
                  >
                    <option value={20}>20</option>
                    <option value={25}>25</option>
                    <option value={30}>30</option>
                    <option value={50}>50</option>
                    <option value={100}>100</option>
                    <option value={0}>All</option>
                  </select>
                  <span className="text-[#545270] dark:text-[#9D9BB8]">/ page</span>
                </label>

                {/* Column Visibility Picker (every column except University / Program is hideable) */}
                {viewMode === 'table' && (
                  <div ref={columnsMenuRef} className="relative">
                    <button
                      type="button"
                      onClick={() => setColumnsMenuOpen((o) => !o)}
                      aria-expanded={columnsMenuOpen}
                      className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#17162E] bg-[#F0EDFF] px-3 py-1.5 text-xs font-extrabold text-[#17162E] hover:bg-[#FFD426] dark:border-[#7666EE] dark:bg-[#231F4D] dark:text-[#F8FAFC] dark:hover:bg-[#312B6B]"
                    >
                      <Columns3 className="h-3.5 w-3.5 text-[#5B4CE6] dark:text-[#FFD426]" />
                      <span>Hide / show columns</span>
                      {hiddenColumnIds.length > 0 && (
                        <span className="rounded bg-[#FFD426] px-1.5 py-0.5 text-[10px] font-extrabold text-[#17162E] tabular-nums">
                          {hiddenColumnIds.length} hidden
                        </span>
                      )}
                    </button>

                    {columnsMenuOpen && (
                      <div className="absolute right-0 z-40 mt-2 w-60 rounded-xl border-2 border-[#17162E] bg-white p-3 shadow-[4px_4px_0px_#17162E] dark:border-[#3B3870] dark:bg-[#141824] dark:shadow-xl dark:shadow-black/50">
                        <div className="mb-2 flex items-center justify-between border-b border-[#E2E7F0] pb-2 dark:border-[#252E42]">
                          <span className="text-xs font-extrabold text-[#17162E] dark:text-[#F8FAFC]">
                            Visible columns
                          </span>
                          {hiddenColumnIds.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setHiddenColumnIds([])}
                              className="text-[11px] font-bold text-[#5B4CE6] hover:underline dark:text-[#FFD426]"
                            >
                              Show all
                            </button>
                          )}
                        </div>
                        <div className="mb-2 rounded-md bg-[#F4F1FE] px-2 py-1 text-[11px] font-semibold text-[#545270] dark:bg-[#1C2336] dark:text-[#C3CFDF]">
                          University / Program (always shown)
                        </div>
                        <div className="grid max-h-72 gap-1.5 overflow-y-auto pr-1 text-xs">
                          {ALL_TOGGLEABLE_COLUMNS.map((col) => {
                            const visible = !hiddenColumnSet.has(col.id);
                            return (
                              <label
                                key={col.id}
                                className="flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 font-medium text-[#17162E] hover:bg-[#F3F0FF] dark:text-[#F8FAFC] dark:hover:bg-[#1C2336]"
                              >
                                <input
                                  type="checkbox"
                                  checked={visible}
                                  onChange={() => toggleColumn(col.id)}
                                  className="h-4 w-4 rounded accent-[#5B4CE6] dark:accent-[#FACC15]"
                                />
                                <span>{col.label}</span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className="inline-flex rounded-lg border border-[#D8DFE9] bg-white p-0.5 dark:border-[#2A3950] dark:bg-[#151F2E]">
                  <button
                    type="button"
                    onClick={() => setViewMode('table')}
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-semibold ${
                      viewMode === 'table'
                        ? 'bg-[#EEF3FF] text-[#1E40AF] dark:bg-[#1C2C46] dark:text-[#7DA8FF]'
                        : 'text-[#526075] dark:text-[#96A5BA]'
                    }`}
                  >
                    <Table2 className="h-3.5 w-3.5" />
                    Table
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('cards')}
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-semibold ${
                      viewMode === 'cards'
                        ? 'bg-[#EEF3FF] text-[#1E40AF] dark:bg-[#1C2C46] dark:text-[#7DA8FF]'
                        : 'text-[#526075] dark:text-[#96A5BA]'
                    }`}
                  >
                    <LayoutGrid className="h-3.5 w-3.5" />
                    Cards
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    exportProgramsCSV(
                      sorted,
                      notes,
                      tab === 'shortlist'
                        ? 'studienatlas-shortlist.csv'
                        : 'studienatlas-programs.csv'
                    );
                    showToast('CSV exported');
                  }}
                  disabled={sorted.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8DFE9] bg-white px-3 py-2 text-xs font-semibold text-[#101828] hover:bg-[#F8F9FC] disabled:opacity-50 dark:border-[#2A3950] dark:bg-[#151F2E] dark:text-[#EEF2F7]"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export CSV
                </button>

                {tab === 'shortlist' && (
                  <>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      disabled={sorted.length === 0}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8DFE9] bg-white px-3 py-2 text-xs font-semibold text-[#101828] hover:bg-[#F8F9FC] disabled:opacity-50 dark:border-[#2A3950] dark:bg-[#151F2E] dark:text-[#EEF2F7]"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      Print / PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        exportBackupJSON({
                          shortlist: shortlistIds,
                          notes,
                          customPrograms: [],
                          editedPrograms: {},
                        });
                        showToast('Backup JSON downloaded');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8DFE9] bg-white px-3 py-2 text-xs font-semibold text-[#101828] hover:bg-[#F8F9FC] dark:border-[#2A3950] dark:bg-[#151F2E] dark:text-[#EEF2F7]"
                    >
                      <FileJson className="h-3.5 w-3.5" />
                      Backup JSON
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8DFE9] bg-white px-3 py-2 text-xs font-semibold text-[#101828] hover:bg-[#F8F9FC] dark:border-[#2A3950] dark:bg-[#151F2E] dark:text-[#EEF2F7]"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      Restore
                    </button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="application/json"
                      onChange={handleImportBackup}
                      className="hidden"
                    />
                  </>
                )}
              </div>
            </div>

            {/* Live summary strip */}
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#526075] dark:text-[#96A5BA] tabular-nums">
              <div className="flex flex-wrap items-center gap-4">
                <span>
                  Showing{' '}
                  <strong className="text-[#101828] dark:text-[#EEF2F7]">
                    {sorted.length === 0 ? '0' : `${rangeStart}–${rangeEnd}`}
                  </strong>{' '}
                  of <strong className="text-[#101828] dark:text-[#EEF2F7]">{sorted.length}</strong>{' '}
                  {sorted.length === 1 ? 'program' : 'programs'}
                </span>
                {confirmationCount > 0 && (
                  <span>
                    {confirmationCount} with a deadline to confirm
                    {pageSize > 0 && pageStart + paginated.length <= matchCount && (
                      <button
                        type="button"
                        onClick={() => goToPage(Math.floor(matchCount / pageSize) + 1)}
                        className="ml-1.5 font-semibold underline"
                      >
                        View group
                      </button>
                    )}
                  </span>
                )}
                <span>
                  Free tuition: <strong className="text-[#101828] dark:text-[#EEF2F7]">{freeCount}</strong>
                </span>
                <span>
                  No-NC: <strong className="text-[#101828] dark:text-[#EEF2F7]">{noNcCount}</strong>
                </span>
                <span>
                  No VPD: <strong className="text-[#101828] dark:text-[#EEF2F7]">{noVpdCount}</strong>
                </span>
              </div>
              <span>Click any course title for full requirements, portal links &amp; notes · 2027 QS / THE ranks</span>
            </div>

            {/* Shortlist Comparison Bar */}
            {tab === 'shortlist' && shortlistIds.length > 0 && (
              <div className="no-print mb-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D4DFF5] bg-[#F2F6FF] px-4 py-2.5 text-xs dark:border-[#243554] dark:bg-[#131D2E]">
                <div>
                  <strong className="text-[#101828] dark:text-[#EEF2F7]">
                    {compareIds.size} selected for comparison
                  </strong>
                  <span className="ml-2 text-[#526075] dark:text-[#96A5BA]">
                    Check 2 or more programs in the table below to compare side by side.
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {compareIds.size > 0 && (
                    <button
                      type="button"
                      onClick={() => setCompareIds(new Set())}
                      className="text-xs font-semibold text-[#526075] hover:underline dark:text-[#96A5BA]"
                    >
                      Clear selection
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={compareIds.size < 2}
                    onClick={() => setShowCompare(true)}
                    className="rounded-lg bg-[#1E40AF] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-45 dark:bg-[#7DA8FF] dark:text-[#0E1520]"
                  >
                    Compare ({compareIds.size})
                  </button>
                </div>
              </div>
            )}

            {/* Hidden Columns Quick-Restore Strip */}
            {viewMode === 'table' && hiddenColumnIds.length > 0 && (
              <div className="no-print mb-2.5 flex flex-wrap items-center gap-2 rounded-xl border border-[#DFDCF0] bg-[#F4F1FE] px-3 py-2 text-xs dark:border-[#3B3870] dark:bg-[#191B2C]">
                <span className="font-bold text-[#545270] dark:text-[#C3CFDF]">
                  Hidden columns (click to restore):
                </span>
                {hiddenColumnIds.map((cid) => {
                  const col = ALL_TOGGLEABLE_COLUMNS.find((c) => c.id === cid);
                  return (
                    <button
                      key={cid}
                      type="button"
                      onClick={() => toggleColumn(cid)}
                      className="inline-flex items-center gap-1 rounded-md border border-[#17162E]/30 bg-white px-2 py-0.5 font-bold text-[#5B4CE6] hover:bg-[#FFD426] hover:text-[#17162E] dark:border-[#4B42A3] dark:bg-[#231F4D] dark:text-[#C4BDFF] dark:hover:bg-[#FFD426] dark:hover:text-[#17162E]"
                    >
                      <span>+ {col?.label ?? cid}</span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setHiddenColumnIds([])}
                  className="ml-auto font-extrabold text-[#5B4CE6] hover:underline dark:text-[#FFD426]"
                >
                  Show all columns
                </button>
              </div>
            )}

            {/* Empty State or Table/Cards */}
            {sorted.length === 0 ? (
              <div className="rounded-xl border border-[#E2E7F0] bg-white p-10 text-center dark:border-[#263549] dark:bg-[#151F2E]">
                <p className="text-base font-semibold text-[#101828] dark:text-[#EEF2F7]">
                  {tab === 'shortlist' && shortlistIds.length === 0
                    ? 'Your shortlist is empty'
                    : 'No programs match your current filters'}
                </p>
                <p className="mt-1 text-sm text-[#526075] dark:text-[#96A5BA]">
                  {tab === 'shortlist' && shortlistIds.length === 0
                    ? 'Browse the Explorer and click Shortlist on programs you want to compare.'
                    : 'Try widening your filters or clearing the Hide mismatches toggle.'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    if (tab === 'shortlist' && shortlistIds.length === 0) {
                      setTab('explorer');
                    } else {
                      setFilters(DEFAULT_FILTERS);
                      setProfile((p) => ({ ...p, eligibleOnly: false }));
                    }
                  }}
                  className="mt-4 rounded-lg bg-[#1E40AF] px-4 py-2 text-xs font-semibold text-white dark:bg-[#7DA8FF] dark:text-[#0E1520]"
                >
                  {tab === 'shortlist' && shortlistIds.length === 0
                    ? 'Browse all programs'
                    : 'Reset filters'}
                </button>
              </div>
            ) : resultGroups.filter((group) => group.programs.length > 0).map((group) => {
              const viewProps = {
                programs: group.programs,
                deadlineNeedsConfirmation: group.needsConfirmation,
                shortlist: shortlistSet,
                onToggleShortlist: toggleShortlist,
                onSelectProgram: (p: Program) => setSelectedProgramId(p.id),
                onOpenRequirements: (p: Program) => setRequirementsProgramId(p.id),
                profile,
              };

              return (
                <section key={group.key} className={group.needsConfirmation ? 'mt-4' : undefined}>
                  {group.needsConfirmation && (
                    <div className="mb-2">
                      <h2 className="text-base font-bold text-[#101828] dark:text-[#F8FAFC]">
                        Deadline needs confirmation
                      </h2>
                      <p className="mt-1 text-xs text-[#526075] dark:text-[#C3CFDF]">
                        The stored deadline has no intake label. Check the university’s application dates for your intake.
                      </p>
                    </div>
                  )}
                  {viewMode === 'table' ? (
                    <ProgramTable
                      {...viewProps}
                      sortKey={sortKey}
                      sortDir={sortDir}
                      onSort={handleSort}
                      hiddenColumns={hiddenColumnSet}
                      selectable={tab === 'shortlist'}
                      selectedForCompare={compareIds}
                      onToggleCompare={toggleCompare}
                    />
                  ) : (
                    <ProgramCards {...viewProps} />
                  )}
                </section>
              );
            })}

            {/* Pagination Bar */}
            {sorted.length > 0 && totalPages > 1 && (
              <nav
                aria-label="Pagination"
                className="no-print mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-[#17162E] bg-white px-4 py-3 shadow-[4px_4px_0px_#17162E] dark:border-[#3B3870] dark:bg-[#141824] dark:shadow-lg dark:shadow-black/30"
              >
                <span className="text-xs font-semibold text-[#545270] tabular-nums dark:text-[#C3CFDF]">
                  Page <strong className="text-[#17162E] dark:text-[#F8FAFC]">{safePage}</strong> of{' '}
                  <strong className="text-[#17162E] dark:text-[#F8FAFC]">{totalPages}</strong> · Showing{' '}
                  {rangeStart}–{rangeEnd} of {sorted.length} programs
                </span>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => goToPage(safePage - 1)}
                    className="inline-flex items-center gap-1 rounded-lg border-2 border-[#17162E] bg-white px-3 py-1.5 text-xs font-bold text-[#17162E] hover:bg-[#FFF9D6] disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#3A465C] dark:bg-[#0F131D] dark:text-[#F8FAFC] dark:hover:border-[#FACC15]"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Prev
                  </button>

                  {pageNumbers.map((item, idx) =>
                    item === 'ellipsis' ? (
                      <span key={`e-${idx}`} className="px-1.5 text-xs font-bold text-[#545270] dark:text-[#C3CFDF]">
                        …
                      </span>
                    ) : (
                      <button
                        key={item}
                        type="button"
                        onClick={() => goToPage(item)}
                        aria-current={item === safePage ? 'page' : undefined}
                        className={`min-w-[34px] rounded-lg border-2 px-2.5 py-1.5 text-xs font-extrabold tabular-nums transition-all ${
                          item === safePage
                            ? 'border-[#17162E] bg-[#FFD426] text-[#17162E] shadow-[2px_2px_0px_#17162E] dark:border-[#FACC15]'
                            : 'border-[#DFDCF0] bg-white text-[#17162E] hover:border-[#17162E] hover:bg-[#F0EDFF] dark:border-[#3A465C] dark:bg-[#0F131D] dark:text-[#F8FAFC] dark:hover:border-[#B8B0FF]'
                        }`}
                      >
                        {item}
                      </button>
                    )
                  )}

                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => goToPage(safePage + 1)}
                    className="inline-flex items-center gap-1 rounded-lg border-2 border-[#17162E] bg-white px-3 py-1.5 text-xs font-bold text-[#17162E] hover:bg-[#FFF9D6] disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#3A465C] dark:bg-[#0F131D] dark:text-[#F8FAFC] dark:hover:border-[#FACC15]"
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </nav>
            )}
          </>
        )}
      </main>

      {/* Footer Disclaimer */}
      <footer className="no-print mt-10 border-t border-[#E7E4F5] bg-white/80 dark:border-[#262442] dark:bg-[#16152B]/80">
        <div className="mx-auto flex w-full flex-wrap items-center justify-between gap-3 px-4 py-5 text-xs text-[#545270] dark:text-[#9D9BB8] sm:px-6 lg:px-8">
          <p className="max-w-4xl leading-relaxed">
            <strong className="font-semibold text-[#17162E] dark:text-[#F1F0FB]">Disclaimer:</strong>{' '}
            Information on Studienatlas is gathered from DAAD and public university websites to help you discover and shortlist German CS &amp; Tech Master’s programs faster. We cannot guarantee that every deadline, fee, GPA cutoff, VPD rule, or NC status is 100% accurate or up to date — always verify directly on the university’s official webpage before submitting an application.
          </p>
          <p className="w-full leading-relaxed">
            <strong aria-hidden="true">*</strong>{' '}
            For programs marked with an asterisk, check directly with the university for the latest information.
          </p>
          <span className="font-semibold text-[#6F5CEB] dark:text-[#A99BFF]">
            Studienatlas · {allPrograms.length} Master’s Programs
          </span>
        </div>
      </footer>

      {/* Slide-over Detail Drawer */}
      <DetailDrawer
        program={selectedProgram}
        onClose={() => setSelectedProgramId(null)}
        isSaved={selectedProgram ? shortlistSet.has(selectedProgram.id) : false}
        onToggleShortlist={toggleShortlist}
        note={selectedProgram ? notes[selectedProgram.id] ?? '' : ''}
        onNoteChange={(id, text) => setNotes((prev) => ({ ...prev, [id]: text }))}
        onEdit={(p) => setSuggestTarget(p)}
        profile={profile}
      />

      {/* Requirements Pop-up Modal */}
      <RequirementsModal
        program={requirementsProgram}
        onClose={() => setRequirementsProgramId(null)}
        isSaved={requirementsProgram ? shortlistSet.has(requirementsProgram.id) : false}
        onToggleShortlist={toggleShortlist}
        onOpenFullDrawer={(p) => setSelectedProgramId(p.id)}
      />

      {/* Side-by-side Compare Modal */}
      {showCompare && (
        <CompareModal programs={compareList} onClose={() => setShowCompare(false)} />
      )}

      {/* Moderated Suggest Program / Correction Modal */}
      {suggestTarget !== undefined && (
        <SuggestProgramModal
          initial={suggestTarget}
          onClose={() => setSuggestTarget(undefined)}
          onSubmittedToast={showToast}
        />
      )}

      {/* Report Issue / Feedback Modal */}
      {showReportModal && (
        <ReportIssueModal
          onClose={() => setShowReportModal(false)}
          onSubmittedToast={showToast}
        />
      )}

      {/* Toast feedback */}
      {toast && (
        <div
          role="status"
          className="no-print fixed bottom-5 right-5 z-50 rounded-lg bg-[#101828] px-4 py-2.5 text-xs font-semibold text-white shadow-lg dark:bg-[#EEF2F7] dark:text-[#0E1520]"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
