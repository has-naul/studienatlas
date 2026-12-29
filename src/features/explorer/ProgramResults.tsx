import type { ActiveTab, Program, StudentProfile } from '../../types';
import { ProgramCards } from './ProgramCards';
import { ProgramTable } from './ProgramTable';
import type { ViewMode } from './Toolbar';
import type { Columns } from './useColumns';
import type { Results } from './useResults';

interface ProgramResultsProps {
  tab: ActiveTab;
  results: Results;
  columns: Columns;
  viewMode: ViewMode;
  profile: StudentProfile;
  shortlist: Set<string>;
  onToggleShortlist: (id: string) => void;
  onSelectProgram: (program: Program) => void;
  onOpenRequirements: (program: Program) => void;
  compareIds: Set<string>;
  onToggleCompare: (id: string) => void;
}

/** The current page of results, as a table or cards, in one or two groups. */
export function ProgramResults({
  tab,
  results: { resultGroups, sortKey, sortDir, handleSort },
  columns,
  viewMode,
  profile,
  shortlist,
  onToggleShortlist,
  onSelectProgram,
  onOpenRequirements,
  compareIds,
  onToggleCompare,
}: ProgramResultsProps) {
  return (
    <>
      {resultGroups.filter((group) => group.programs.length > 0).map((group) => {
          const viewProps = {
            programs: group.programs,
            shortlist,
            onToggleShortlist,
            onSelectProgram,
            onOpenRequirements,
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
                    The university gives no general date for your applicant group. Check its application dates.
                  </p>
                </div>
              )}
              {viewMode === 'table' ? (
                <ProgramTable
                  {...viewProps}
                  sortKey={sortKey}
                  sortDir={sortDir}
                  onSort={handleSort}
                  hiddenColumns={columns.hiddenColumnSet}
                  selectable={tab === 'shortlist'}
                  selectedForCompare={compareIds}
                  onToggleCompare={onToggleCompare}
                />
              ) : (
                <ProgramCards
                  {...viewProps}
                  selectedForCompare={compareIds}
                  onToggleCompare={tab === 'shortlist' ? onToggleCompare : undefined}
                />
              )}
            </section>
          );
        })}
    </>
  );
}
