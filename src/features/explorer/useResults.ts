import { useEffect, useMemo, useRef, useState } from 'react';
import { useSavedState } from '../../hooks/useSavedData';
import type { ActiveTab, FilterState, Program, SortKey, StudentProfile } from '../../types';
import { deadlineFilterStatus, filterPrograms, isSurelyClosed, sortPrograms } from '../../utils/programs';

interface ResultsOptions {
  programs: Program[];
  filters: FilterState;
  profile: StudentProfile;
  tab: ActiveTab;
}

/** Filters, sorts and pages the given programs. */
export function useResults({ programs, filters, profile, tab }: ResultsOptions) {
  const [sortKey, setSortKey] = useState<SortKey>('open');
  const [sortDir, setSortDir] = useState<1 | -1>(1);
  const [pageSize, setPageSize] = useSavedState<number>('pageSize', 25);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const resultsTopRef = useRef<HTMLDivElement>(null);

  // Reset to page 1 whenever filters, profile, tab, sort, or page size change
  useEffect(() => {
    setCurrentPage(1);
  }, [filters, profile, tab, sortKey, sortDir, pageSize]);

  const { filtered, closedCount } = useMemo(() => {
    // Saved programs never disappear from the shortlist, whatever is set in the Explorer.
    if (tab === 'shortlist') return { filtered: programs, closedCount: 0 };
    const found = filterPrograms(programs, filters, profile);
    const notClosed = found.filter((p) => !isSurelyClosed(p));
    return {
      filtered: filters.showClosed ? found : notClosed,
      closedCount: found.length - notClosed.length,
    };
  }, [programs, filters, profile, tab]);

  const { sorted, confirmationCount } = useMemo(() => {
    const ordered = sortPrograms(filtered, sortKey, sortDir, profile);
    if (!filters.deadlineBy || tab === 'shortlist') return { sorted: ordered, confirmationCount: 0 };

    const matches: Program[] = [];
    const needsConfirmation: Program[] = [];
    for (const program of ordered) {
      const group = deadlineFilterStatus(program, filters) === 'check'
        ? needsConfirmation
        : matches;
      group.push(program);
    }
    return {
      sorted: [...matches, ...needsConfirmation],
      confirmationCount: needsConfirmation.length,
    };
  }, [filtered, sortKey, sortDir, filters, profile, tab]);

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

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 1 ? -1 : 1));
    } else {
      setSortKey(key);
      setSortDir(1);
    }
  };

  return {
    sorted,
    /** Closed programs among the results, shown or not. Always 0 in the shortlist. */
    closedCount,
    confirmationCount,
    resultGroups,
    matchCount,
    pageStart,
    pageCount: paginated.length,
    rangeStart,
    rangeEnd,
    totalPages,
    safePage,
    pageNumbers,
    goToPage,
    pageSize,
    setPageSize,
    sortKey,
    sortDir,
    handleSort,
    resultsTopRef,
  };
}

export type Results = ReturnType<typeof useResults>;
