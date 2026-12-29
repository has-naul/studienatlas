import { NotConfirmed } from '../../components/NotConfirmed';
import { ProgramName } from '../../components/ProgramName';
import { NEEDS_CHECKING } from '../../rules/text';
import { ArrowDown, ArrowUp, ArrowUpDown, Bookmark, ExternalLink, FileText } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { DeadlineText } from '../deadlines/DeadlineText';
import { TableTuition } from '../fees/Tuition';
import { TableMatchBadge, matchRowTint } from '../matching/MatchBadge';
import type { Program, SortKey, StudentProfile } from '../../types';
import {
  evaluateEligibility,
  formatEuro,
  hasActiveProfile,
  intakeSeason,
  shortDegree,
} from '../../utils/programs';

export type ToggleableColumnId =
  | 'eligibility'
  | 'intake'
  | 'deadline'
  | 'route'
  | 'vpd'
  | 'restricted'
  | 'ielts'
  | 'gre'
  | 'gpa'
  | 'exam'
  | 'tuition'
  | 'fee'
  | 'qs_the'
  | 'actions';

export const ALL_TOGGLEABLE_COLUMNS: Array<{ id: ToggleableColumnId; label: string }> = [
  { id: 'eligibility', label: 'Match (Profile)' },
  { id: 'intake', label: 'Intake' },
  { id: 'deadline', label: 'Deadline' },
  { id: 'route', label: 'Portal & Route' },
  { id: 'vpd', label: 'VPD' },
  { id: 'restricted', label: 'Restricted' },
  { id: 'ielts', label: 'IELTS' },
  { id: 'gre', label: 'GRE' },
  { id: 'gpa', label: 'Min GPA / Reqs' },
  { id: 'exam', label: 'Exam / Interview' },
  { id: 'tuition', label: 'Tuition / Fees' },
  { id: 'fee', label: 'App fee' },
  { id: 'qs_the', label: 'QS / THE' },
  { id: 'actions', label: 'Actions' },
];

interface ProgramTableProps {
  programs: Program[];
  sortKey: SortKey;
  sortDir: 1 | -1;
  onSort: (key: SortKey) => void;
  shortlist: Set<string>;
  onToggleShortlist: (id: string) => void;
  onSelectProgram: (program: Program) => void;
  onOpenRequirements: (program: Program) => void;
  profile: StudentProfile;
  hiddenColumns: Set<ToggleableColumnId>;
  selectable?: boolean;
  selectedForCompare?: Set<string>;
  onToggleCompare?: (id: string) => void;
}

const MIDDLE_COLUMNS: Array<{
  id: ToggleableColumnId;
  key: SortKey;
  label: string;
  className?: string;
}> = [
  { id: 'intake', key: 'intake', label: 'Intake', className: 'min-w-[100px]' },
  { id: 'deadline', key: 'deadline', label: 'Deadline', className: 'min-w-[100px]' },
  { id: 'route', key: 'route', label: 'Portal & Route', className: 'min-w-[180px]' },
  { id: 'vpd', key: 'vpd', label: 'VPD', className: 'min-w-[70px]' },
  { id: 'restricted', key: 'restricted', label: 'Restricted', className: 'min-w-[82px]' },
  { id: 'ielts', key: 'ielts', label: 'IELTS', className: 'min-w-[56px]' },
  { id: 'gre', key: 'gre', label: 'GRE', className: 'min-w-[96px]' },
  { id: 'gpa', key: 'gpa', label: 'Min GPA / Reqs', className: 'min-w-[115px]' },
  { id: 'exam', key: 'exam', label: 'Exam / Interview', className: 'min-w-[160px]' },
  { id: 'tuition', key: 'tuition', label: 'Tuition / Fees', className: 'min-w-[106px]' },
  { id: 'fee', key: 'fee', label: 'App fee', className: 'min-w-[78px]' },
];

/** Neutral, so that an unconfirmed value never looks like good or bad news. */
const GREY_CHIP =
  'bg-[#F1F4F9] text-[#526075] dark:border dark:border-[#36425B] dark:bg-[#1E2536] dark:text-[#D5DFEC]';

export function ProgramTable({
  programs,
  sortKey,
  sortDir,
  onSort,
  shortlist,
  onToggleShortlist,
  onSelectProgram,
  onOpenRequirements,
  profile,
  hiddenColumns,
  selectable = false,
  selectedForCompare,
  onToggleCompare,
}: ProgramTableProps) {
  const showEligibility = hasActiveProfile(profile) && !hiddenColumns.has('eligibility');
  const visibleMiddle = MIDDLE_COLUMNS.filter((c) => !hiddenColumns.has(c.id));
  const showQsThe = !hiddenColumns.has('qs_the');
  const showActions = !hiddenColumns.has('actions');

  const topScrollRef = useRef<HTMLDivElement>(null);
  const bottomScrollRef = useRef<HTMLDivElement>(null);
  const tableRef = useRef<HTMLTableElement>(null);
  const syncingRef = useRef<'top' | 'bottom' | null>(null);
  const [contentWidth, setContentWidth] = useState(0);
  const [hasOverflow, setHasOverflow] = useState(false);

  useEffect(() => {
    const updateWidths = () => {
      const tbl = tableRef.current;
      const scroller = bottomScrollRef.current;
      if (!tbl || !scroller) return;
      setContentWidth(tbl.scrollWidth);
      setHasOverflow(tbl.scrollWidth > scroller.clientWidth + 2);
    };
    updateWidths();
    const ro = new ResizeObserver(updateWidths);
    if (tableRef.current) ro.observe(tableRef.current);
    if (bottomScrollRef.current) ro.observe(bottomScrollRef.current);
    window.addEventListener('resize', updateWidths);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', updateWidths);
    };
  }, [programs.length, hiddenColumns, showEligibility]);

  const handleTopScroll = () => {
    if (syncingRef.current === 'bottom') {
      syncingRef.current = null;
      return;
    }
    syncingRef.current = 'top';
    if (topScrollRef.current && bottomScrollRef.current) {
      bottomScrollRef.current.scrollLeft = topScrollRef.current.scrollLeft;
    }
  };

  const handleBottomScroll = () => {
    if (syncingRef.current === 'top') {
      syncingRef.current = null;
      return;
    }
    syncingRef.current = 'bottom';
    if (topScrollRef.current && bottomScrollRef.current) {
      topScrollRef.current.scrollLeft = bottomScrollRef.current.scrollLeft;
    }
  };

  return (
    <div className="space-y-1.5">
      {/* Synchronized Top Horizontal Slider */}
      {hasOverflow && (
        <div
          ref={topScrollRef}
          onScroll={handleTopScroll}
          aria-label="Horizontal table scroll slider"
          className="table-slider no-print overflow-x-auto rounded-full border border-[#DFDCF0] bg-[#F4F1FE] px-1 py-0.5 dark:border-[#2E3548] dark:bg-[#141824]"
        >
          <div style={{ width: `${contentWidth}px`, height: '1px' }} />
        </div>
      )}

      <div
        ref={bottomScrollRef}
        onScroll={handleBottomScroll}
        className="table-slider overflow-x-auto rounded-2xl border-2 border-[#17162E] bg-white shadow-[5px_5px_0px_#17162E] dark:border-[#3B3870] dark:bg-[#141824] dark:shadow-xl dark:shadow-black/40"
      >
        <table ref={tableRef} className="w-full border-collapse text-left tabular-nums">
          <thead>
            <tr className="border-b-2 border-[#17162E] bg-[#5B4CE6] text-[12px] font-bold text-white dark:border-[#3B3870] dark:bg-[#24205C]">
              {selectable && <th className="w-9 px-3 py-3 text-center">Cmp</th>}
              {showEligibility && (
                <th className="whitespace-nowrap px-3 py-3">
                  <button
                    type="button"
                    onClick={() => onSort('eligibility')}
                    className="inline-flex items-center gap-1 hover:text-[#FFD426]"
                  >
                    Match
                    {sortKey === 'eligibility' ? (
                      sortDir > 0 ? (
                        <ArrowUp className="h-4 w-4 stroke-[2.75] text-[#FFD426]" />
                      ) : (
                        <ArrowDown className="h-4 w-4 stroke-[2.75] text-[#FFD426]" />
                      )
                    ) : (
                      <ArrowUpDown className="h-3.5 w-3.5 stroke-[2.4] text-white/90" />
                    )}
                  </button>
                </th>
              )}

              {/* Locked always-visible University / Program column */}
              <th className="min-w-[260px] px-3.5 py-3">
                <div className="inline-flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onSort('university')}
                    className={`inline-flex items-center gap-1 hover:text-[#FFD426] ${
                      sortKey === 'university' ? 'text-[#FFD426]' : ''
                    }`}
                  >
                    University
                    {sortKey === 'university' ? (
                      sortDir > 0 ? (
                        <ArrowUp className="h-4 w-4 stroke-[2.75]" />
                      ) : (
                        <ArrowDown className="h-4 w-4 stroke-[2.75]" />
                      )
                    ) : (
                      <ArrowUpDown className="h-3.5 w-3.5 stroke-[2.4] text-white/90" />
                    )}
                  </button>
                  <span className="opacity-50">/</span>
                  <button
                    type="button"
                    onClick={() => onSort('name')}
                    className={`inline-flex items-center gap-1 hover:text-[#FFD426] ${
                      sortKey === 'name' ? 'text-[#FFD426]' : ''
                    }`}
                  >
                    Program
                    {sortKey === 'name' ? (
                      sortDir > 0 ? (
                        <ArrowUp className="h-4 w-4 stroke-[2.75]" />
                      ) : (
                        <ArrowDown className="h-4 w-4 stroke-[2.75]" />
                      )
                    ) : (
                      <ArrowUpDown className="h-3.5 w-3.5 stroke-[2.4] text-white/90" />
                    )}
                  </button>
                </div>
              </th>

              {visibleMiddle.map((col) => {
                const active = sortKey === col.key;
                return (
                  <th
                    key={col.id}
                    className={`whitespace-nowrap px-3 py-3 ${col.className ?? ''} ${
                      active ? 'text-[#FFD426]' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSort(col.key)}
                      className="inline-flex items-center gap-1 hover:text-[#FFD426]"
                    >
                      {col.label}
                      {active ? (
                        sortDir > 0 ? (
                          <ArrowUp className="h-4 w-4 stroke-[2.75]" />
                        ) : (
                          <ArrowDown className="h-4 w-4 stroke-[2.75]" />
                        )
                      ) : (
                        <ArrowUpDown className="h-3.5 w-3.5 stroke-[2.4] text-white/90" />
                      )}
                    </button>
                  </th>
                );
              })}

              {showQsThe && (
                <th className="whitespace-nowrap min-w-[110px] px-3 py-3">
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onSort('qs')}
                      className={`inline-flex items-center gap-1 hover:text-[#FFD426] ${
                        sortKey === 'qs' ? 'text-[#FFD426]' : ''
                      }`}
                    >
                      QS
                      {sortKey === 'qs' ? (
                        sortDir > 0 ? (
                          <ArrowUp className="h-4 w-4 stroke-[2.75]" />
                        ) : (
                          <ArrowDown className="h-4 w-4 stroke-[2.75]" />
                        )
                      ) : (
                        <ArrowUpDown className="h-3.5 w-3.5 stroke-[2.4] text-white/90" />
                      )}
                    </button>
                    <span className="opacity-50">/</span>
                    <button
                      type="button"
                      onClick={() => onSort('the')}
                      className={`inline-flex items-center gap-1 hover:text-[#FFD426] ${
                        sortKey === 'the' ? 'text-[#FFD426]' : ''
                      }`}
                    >
                      THE
                      {sortKey === 'the' ? (
                        sortDir > 0 ? (
                          <ArrowUp className="h-4 w-4 stroke-[2.75]" />
                        ) : (
                          <ArrowDown className="h-4 w-4 stroke-[2.75]" />
                        )
                      ) : (
                        <ArrowUpDown className="h-3.5 w-3.5 stroke-[2.4] text-white/90" />
                      )}
                    </button>
                  </div>
                </th>
              )}

              {showActions && <th className="whitespace-nowrap px-3 py-3">Actions</th>}
            </tr>
          </thead>

          <tbody className="divide-y divide-[#E2E7F0] text-[13px] text-[#17162E] dark:divide-[#252E42] dark:text-[#F8FAFC]">
            {programs.map((p) => {
              const isSaved = shortlist.has(p.id);
              const elig = showEligibility ? evaluateEligibility(p, profile) : null;

              return (
                <tr
                  key={p.id}
                  className={`align-top transition-colors hover:bg-[#F3F0FF] dark:hover:bg-[#1C2336] ${matchRowTint(elig)}`}
                >
                  {selectable && (
                    <td className="px-3 py-3 text-center">
                      <input
                        type="checkbox"
                        aria-label={`Select ${p.name} for comparison`}
                        checked={selectedForCompare?.has(p.id) ?? false}
                        onChange={() => onToggleCompare?.(p.id)}
                        className="h-4 w-4 cursor-pointer rounded accent-[#5B4CE6] dark:accent-[#FACC15]"
                      />
                    </td>
                  )}

                  {showEligibility && elig && (
                    <td className="whitespace-nowrap px-3 py-3">
                      <TableMatchBadge result={elig} />
                    </td>
                  )}

                  {/* Always-visible University / Program cell */}
                  <td className="px-3.5 py-3">
                    <div className="leading-snug">
                      <span className="text-[14.5px] font-semibold text-[#101828] dark:text-[#F8FAFC]">
                        {p.university}
                      </span>
                      {p.city && (
                        <span className="text-[12px] font-normal text-[#526075] dark:text-[#C3CFDF]">
                          , {p.city}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => onSelectProgram(p)}
                      className="mt-1 block text-left text-[14.5px] font-semibold text-[#5B4CE6] hover:underline dark:text-[#B8B0FF] leading-snug"
                    >
                      <ProgramName program={p} />
                    </button>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11.5px] text-[#526075] dark:text-[#C3CFDF]">
                      <span>{shortDegree(p.degree)}</span>
                      {p.duration && <span>· {p.duration} sem<NotConfirmed program={p} field="duration" inline /></span>}
                      {p.ects && <span>· {p.ects} ECTS<NotConfirmed program={p} field="ects" inline /></span>}
                      {(p.isCustom || p.isEdited) && (
                        <span className="rounded bg-[#EEF3FF] px-1 text-[10px] font-semibold text-[#1E40AF] dark:bg-[#231F4D] dark:text-[#C4BDFF]">
                          {p.isCustom ? 'Custom' : 'Edited'}
                        </span>
                      )}
                    </div>
                  </td>

                  {!hiddenColumns.has('intake') && (
                    <td className="whitespace-nowrap px-3 py-3 text-[12.5px]">
                      {intakeSeason(p)}
                    </td>
                  )}

                  {!hiddenColumns.has('deadline') && (
                    <td className="whitespace-nowrap px-3 py-3 text-[12.5px] font-medium">
                      <DeadlineText program={p} />
                    </td>
                  )}

                  {!hiddenColumns.has('route') && (
                    <td className="px-3 py-3">
                      <span className="inline-block rounded-md bg-[#EEF3FF] px-2 py-0.5 text-[11px] font-semibold text-[#1E40AF] dark:border dark:border-[#4B42A3] dark:bg-[#231F4D] dark:text-[#C4BDFF] whitespace-nowrap">
                        {p.application_route ?? NEEDS_CHECKING}
                      </span>
                      <NotConfirmed program={p} field="route" />
                      <div className="mt-1">
                        <a
                          href={p.portal_url || p.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[12px] font-medium text-[#1E40AF] hover:underline dark:text-[#B8B0FF]"
                        >
                          <span className="max-w-[185px] truncate">{p.portal_name}</span>
                          <ExternalLink className="h-3 w-3 shrink-0" />
                        </a>
                      </div>
                    </td>
                  )}

                  {!hiddenColumns.has('vpd') && (
                    <td className="whitespace-nowrap px-3 py-3">
                      <span
                        className={`inline-block rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                          p.unconfirmed.has('vpd')
                            ? GREY_CHIP
                            : p.vpd_required === 'Yes'
                            ? 'bg-[#FEF3E2] text-[#9A4D09] dark:border dark:border-[#785515] dark:bg-[#3A280B] dark:text-[#FDE047]'
                            : p.vpd_required === 'No'
                              ? 'bg-[#E9F7EF] text-[#157347] dark:border dark:border-[#1E6B53] dark:bg-[#0F3329] dark:text-[#6EE7B7]'
                              : GREY_CHIP
                        }`}
                      >
                        {p.vpd_required ?? NEEDS_CHECKING}
                      </span>
                      <NotConfirmed program={p} field="vpd" />
                    </td>
                  )}

                  {!hiddenColumns.has('restricted') && (
                    <td className="whitespace-nowrap px-3 py-3">
                      <span
                        className={`inline-block rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                          p.unconfirmed.has('restricted') || p.restricted == null
                            ? GREY_CHIP
                            : p.restricted === 'NC'
                            ? 'bg-[#FEF3E2] text-[#9A4D09] dark:border dark:border-[#785515] dark:bg-[#3A280B] dark:text-[#FDE047]'
                            : 'bg-[#E9F7EF] text-[#157347] dark:border dark:border-[#1E6B53] dark:bg-[#0F3329] dark:text-[#6EE7B7]'
                        }`}
                      >
                        {p.restricted ?? 'Unknown'}
                      </span>
                      <NotConfirmed program={p} field="restricted" />
                    </td>
                  )}

                  {!hiddenColumns.has('ielts') && (
                    <td className="whitespace-nowrap px-3 py-3 text-[12.5px] font-medium">
                      {p.ielts != null ? p.ielts.toFixed(1) : 'Unknown'}
                      <NotConfirmed program={p} field="ielts" />
                    </td>
                  )}

                  {!hiddenColumns.has('gre') && (
                    <td className="whitespace-nowrap px-3 py-3">
                      <span
                        className={`inline-block rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                          p.unconfirmed.has('gre')
                            ? GREY_CHIP
                            : p.gre === 'Required'
                            ? 'bg-[#FEF3E2] text-[#9A4D09] dark:border dark:border-[#785515] dark:bg-[#3A280B] dark:text-[#FDE047]'
                            : p.gre === 'Conditional'
                              ? 'bg-[#EEF3FF] text-[#1E40AF] dark:border dark:border-[#4B42A3] dark:bg-[#231F4D] dark:text-[#C4BDFF]'
                              : GREY_CHIP
                        }`}
                      >
                        {p.gre ?? 'Unknown'}
                      </span>
                      <NotConfirmed program={p} field="gre" />
                    </td>
                  )}

                  {!hiddenColumns.has('gpa') && (
                    <td className="whitespace-nowrap px-3 py-3">
                      <button
                        type="button"
                        onClick={() => onOpenRequirements(p)}
                        title={p.gpa_detail || 'Click to view minimum GPA & subject ECTS requirements'}
                        className="group flex flex-col items-start gap-1 text-left"
                      >
                        <span
                          className={`inline-block rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                            p.unconfirmed.has('gpa')
                              ? GREY_CHIP
                              : p.min_gpa != null
                              ? 'bg-[#EEF3FF] text-[#1E40AF] dark:border dark:border-[#4B42A3] dark:bg-[#231F4D] dark:text-[#C4BDFF]'
                              : p.gpa_type === 'Points / Aptitude'
                                ? 'bg-[#FEF3E2] text-[#9A4D09] dark:border dark:border-[#785515] dark:bg-[#3A280B] dark:text-[#FDE047]'
                                : 'bg-[#E9F7EF] text-[#157347] dark:border dark:border-[#1E6B53] dark:bg-[#0F3329] dark:text-[#6EE7B7]'
                          }`}
                        >
                          {p.min_gpa != null
                            ? p.gpa_flexibility === 'tiered' && p.min_gpa_direct != null
                              ? `≤ ${p.min_gpa_direct.toFixed(1)}–${p.min_gpa.toFixed(1)}`
                              : p.gpa_flexibility === 'alternative_route'
                                ? `≤ ${p.min_gpa.toFixed(1)}*`
                                : `≤ ${p.min_gpa.toFixed(1)}`
                            : p.gpa_type === 'Points / Aptitude'
                              ? 'Points'
                              : p.gpa_type === 'Check site'
                                ? 'Check site'
                                : 'No min'}
                        </span>
                        <NotConfirmed program={p} field="gpa" />
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1E40AF] group-hover:underline dark:text-[#B8B0FF]">
                          <FileText className="h-3 w-3" />
                          View reqs
                        </span>
                      </button>
                    </td>
                  )}

                  {!hiddenColumns.has('exam') && (
                    <td className="px-3 py-3">
                      <span
                        className={`inline-block rounded-md px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${
                          p.unconfirmed.has('exam') || p.exam_interview == null
                            ? GREY_CHIP
                            : p.exam_interview === 'None'
                            ? 'bg-[#E9F7EF] text-[#157347] dark:border dark:border-[#1E6B53] dark:bg-[#0F3329] dark:text-[#6EE7B7]'
                            : 'bg-[#FEF3E2] text-[#9A4D09] dark:border dark:border-[#785515] dark:bg-[#3A280B] dark:text-[#FDE047]'
                        }`}
                      >
                        {p.exam_interview ?? 'Unknown'}
                      </span>
                      <NotConfirmed program={p} field="exam" />
                      {p.exam_interview !== 'None' && p.exam_interview_detail && (
                        <div className="mt-1 line-clamp-2 max-w-[190px] text-[11px] leading-tight text-[#526075] dark:text-[#C3CFDF]">
                          {p.exam_interview_detail}
                        </div>
                      )}
                    </td>
                  )}

                  {!hiddenColumns.has('tuition') && (
                    <td className="whitespace-nowrap px-3 py-3">
                      <TableTuition program={p} />
                    </td>
                  )}

                  {!hiddenColumns.has('fee') && (
                    <td className="whitespace-nowrap px-3 py-3 text-[12.5px] font-medium">
                      {formatEuro(p.fee)}
                      <NotConfirmed program={p} field="fee" />
                    </td>
                  )}

                  {showQsThe && (
                    <td
                      className="whitespace-nowrap px-3 py-3 text-[12.5px]"
                      title={`2027 World Ranks — QS: ${p.qs_rank || 'Unranked'}, THE: ${p.the_rank || 'Unranked'}`}
                    >
                      <span className="font-semibold text-[#101828] dark:text-[#F8FAFC]">
                        {p.qs_rank || '—'}
                      </span>
                      <span className="mx-1 text-[#94A3B8]">/</span>
                      <span className="text-[#526075] dark:text-[#C3CFDF]">
                        {p.the_rank || '—'}
                      </span>
                    </td>
                  )}

                  {showActions && (
                    <td className="whitespace-nowrap px-3 py-3">
                      <div className="flex flex-col items-start gap-1.5">
                        <button
                          type="button"
                          onClick={() => onToggleShortlist(p.id)}
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11.5px] font-semibold transition-colors ${
                            isSaved
                              ? 'border-[#1E40AF] bg-[#EEF3FF] text-[#1E40AF] dark:border-[#B8B0FF] dark:bg-[#231F4D] dark:text-[#E2DDFF]'
                              : 'border-[#D8DFE9] bg-white text-[#334155] hover:border-[#1E40AF] hover:text-[#1E40AF] dark:border-[#3A465C] dark:bg-[#0F131D] dark:text-[#F8FAFC] dark:hover:border-[#FACC15] dark:hover:text-[#FDE047]'
                          }`}
                        >
                          <Bookmark className={`h-3.5 w-3.5 ${isSaved ? 'fill-current' : ''}`} />
                          {isSaved ? 'Saved' : 'Shortlist'}
                        </button>
                        <a
                          href={p.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#1E40AF] hover:underline dark:text-[#B8B0FF]"
                        >
                          Webpage
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
