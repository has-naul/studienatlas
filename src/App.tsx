import { useMemo, useState } from 'react';
import { Dialogs } from './components/Dialogs';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { Hero } from './components/Hero';
import { SavedDataPanel } from './components/SavedDataPanel';
import { Toast } from './components/Toast';
import { DeadlineCalendar } from './features/calendar/DeadlineCalendar';
import { EmptyState } from './features/explorer/EmptyState';
import { FilterPanel } from './features/explorer/FilterPanel';
import { HiddenColumnsStrip } from './features/explorer/HiddenColumnsStrip';
import { IntakeSwitch } from './features/explorer/IntakeSwitch';
import { Pagination } from './features/explorer/Pagination';
import { ProgramResults } from './features/explorer/ProgramResults';
import { SummaryStrip } from './features/explorer/SummaryStrip';
import { Toolbar, type ViewMode } from './features/explorer/Toolbar';
import { useColumns } from './features/explorer/useColumns';
import { useResults } from './features/explorer/useResults';
import { ProfileBar } from './features/matching/ProfileBar';
import { CompareBar } from './features/shortlist/CompareBar';
import { programsForTab } from './features/shortlist/programsForTab';
import { ShortlistActions } from './features/shortlist/ShortlistActions';
import { useDialogs } from './hooks/useDialogs';
import { DEFAULT_FILTERS, useFilters } from './hooks/useFilters';
import { useMatchStats, useProfile } from './hooks/useProfile';
import { useBackup } from './hooks/useSavedData';
import { useShortlist } from './hooks/useShortlist';
import { useStudent } from './hooks/useStudent';
import { useTheme } from './hooks/useTheme';
import { useToast } from './hooks/useToast';
import type { ActiveTab, Program } from './types';
import { chosenIntake, cities } from './utils/programs';
import { isPhone } from './utils/screen';

function readInitialTab(): ActiveTab {
  const h = window.location.hash.slice(1);
  return h === 'shortlist' || h === 'calendar' ? h : 'explorer';
}

export default function App() {
  const [tab, setTab] = useState<ActiveTab>(readInitialTab);
  const [viewMode, setViewMode] = useState<ViewMode>('table');
  const [filtersOpen, setFiltersOpen] = useState(() => !isPhone());
  const [profileOpen, setProfileOpen] = useState(true);

  const { dark, toggleDark } = useTheme();
  const { toast, showToast } = useToast();
  const { filters, setFilters } = useFilters(tab);
  const { profile, setProfile } = useProfile();
  const student = useStudent(filters, profile);
  const shortlist = useShortlist(showToast);
  const backup = useBackup({ ...shortlist, showToast });
  const columns = useColumns();
  const dialogs = useDialogs();

  const { shownCount, shortlistSet, toggleShortlist, compareIds } = shortlist;
  const programs = useMemo(
    () => programsForTab(tab, student.programs, shortlistSet),
    [tab, student.programs, shortlistSet]
  );
  const results = useResults({ programs, filters, profile, tab });
  const matchStats = useMatchStats(programs, profile);
  const showClosed = (show: boolean) => setFilters((f) => ({ ...f, showClosed: show }));
  const openDetails = (p: Program) => dialogs.setSelectedProgramId(p.id);

  return (
    <div className="min-h-screen">
      <Header
        tab={tab}
        onTabChange={setTab}
        shortlistCount={shownCount}
        student={student}
        dark={dark}
        onToggleDark={toggleDark}
        onSuggest={() => dialogs.setSuggestTarget(null)}
        onReport={() => dialogs.setShowReportModal(true)}
      />

      <SavedDataPanel backup={backup} />

      <main className="mx-auto w-full px-4 py-3 sm:px-6 sm:py-5 lg:px-8">
        <Hero tab={tab} programCount={student.programs.length}>
          {tab === 'explorer' && <IntakeSwitch filters={filters} setFilters={setFilters} />}
        </Hero>

        {tab === 'calendar' ? (
          <DeadlineCalendar
            programs={student.programs}
            situation={{ group: student.group, intake: chosenIntake(filters, profile) }}
            now={student.now}
            shortlist={shortlistSet}
            onToggleShortlist={toggleShortlist}
            onSelectProgram={openDetails}
          />
        ) : (
          <>
            <ProfileBar
              profile={profile}
              onChange={setProfile}
              eligibleCount={matchStats.eligible}
              checkCount={matchStats.check}
              totalCount={programs.length}
              open={profileOpen}
              onToggleOpen={() => setProfileOpen((o) => !o)}
            />
            <FilterPanel
              filters={filters}
              cities={cities}
              open={filtersOpen}
              onToggleOpen={() => setFiltersOpen((o) => !o)}
              onChange={setFilters}
              onReset={() => setFilters({ ...DEFAULT_FILTERS, intake: filters.intake, showClosed: filters.showClosed })}
            />
            <Toolbar
              {...{ tab, filters, setFilters, results, columns, viewMode, setViewMode, showToast }}
              notes={shortlist.notes}
            >
              {tab === 'shortlist' && (
                <ShortlistActions printDisabled={results.sorted.length === 0} backup={backup} />
              )}
            </Toolbar>
            <SummaryStrip results={results} showClosed={filters.showClosed} onShowClosed={showClosed} />
            {tab === 'shortlist' && shownCount > 0 && (
              <CompareBar
                compareIds={compareIds}
                onClear={shortlist.clearCompare}
                onCompare={() => dialogs.setShowCompare(true)}
              />
            )}
            {viewMode === 'table' && <HiddenColumnsStrip columns={columns} />}
            {results.sorted.length === 0 ? (
              <EmptyState
                shortlistEmpty={tab === 'shortlist' && shownCount === 0}
                hiddenClosed={results.closedCount}
                onShowClosed={() => showClosed(true)}
                onBrowse={() => setTab('explorer')}
                onReset={() => {
                  setFilters(DEFAULT_FILTERS);
                  setProfile((p) => ({ ...p, eligibleOnly: false }));
                }}
              />
            ) : (
              <ProgramResults
                {...{ tab, results, columns, viewMode, profile, compareIds }}
                shortlist={shortlistSet}
                onToggleShortlist={toggleShortlist}
                onSelectProgram={openDetails}
                onOpenRequirements={(p) => dialogs.setRequirementsProgramId(p.id)}
                onToggleCompare={shortlist.toggleCompare}
              />
            )}
            <Pagination results={results} />
          </>
        )}
      </main>

      <Footer programCount={student.programs.length} onClearData={backup.askToClear} />
      <Dialogs {...{ dialogs, shortlist, profile, showToast }} programById={student.programById} />
      <Toast message={toast} />
    </div>
  );
}
