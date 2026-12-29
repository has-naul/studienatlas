import {
  Bookmark, Calendar, Compass, Flag, Menu, Moon, Plus, Sun,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { useClickOutside } from '../hooks/useClickOutside';
import type { useStudent } from '../hooks/useStudent';
import type { ActiveTab } from '../types';
import { GroupSwitch } from './GroupSwitch';

interface HeaderProps {
  tab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  shortlistCount: number;
  student: ReturnType<typeof useStudent>;
  dark: boolean;
  onToggleDark: () => void;
  onSuggest: () => void;
  onReport: () => void;
}

/* Sticky full-width header with progressive collapse:
   1280px+: full 1-row
   1024–1279px: right actions collapse into hamburger menu (still 1-row)
   900–1023px: brand wordmark hides, keeps logo icon + all 3 nav buttons (still 1-row)
   <900px: nav buttons move to row 2, to make room for the group switch and the German time */
export function Header({
  tab,
  onTabChange,
  shortlistCount,
  student,
  dark,
  onToggleDark,
  onSuggest,
  onReport,
}: HeaderProps) {
  const [actionsMenuOpen, setActionsMenuOpen] = useState(false);
  const actionsMenuRef = useRef<HTMLDivElement>(null);
  useClickOutside(actionsMenuRef, actionsMenuOpen, () => setActionsMenuOpen(false));
  /** The form returns the focus to the menu button, because its own entry is gone by then. */
  const openForm = (open: () => void) => {
    actionsMenuRef.current?.querySelector('button')?.focus();
    setActionsMenuOpen(false);
    open();
  };

  return (
    <header className="no-print sticky top-0 z-30 border-b-2 border-[#17162E] bg-white/95 backdrop-blur dark:border-[#7666EE] dark:bg-[#141328]/95">
      <div className="mx-auto flex h-16 w-full items-center justify-between gap-3 px-4 max-[359px]:gap-1.5 max-[359px]:px-2 sm:px-6 lg:px-8">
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
            <span className="hidden whitespace-nowrap lg:block">
              <span className="font-editorial block text-xl font-extrabold leading-none tracking-tight text-[#17162E] dark:text-[#F4F3FF]">
                Studienatlas
              </span>
              <span className="block text-[11px] font-bold text-[#6F5CEB] dark:text-[#FFD426]">
                German CS &amp; Tech Master’s
              </span>
            </span>
          </a>

          <nav aria-label="Primary navigation" className="hidden items-center gap-2 min-[900px]:flex">
            <button
              type="button"
              onClick={() => onTabChange('explorer')}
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
              onClick={() => onTabChange('shortlist')}
              className={`inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition-all lg:px-3.5 lg:py-2 lg:text-sm ${
                tab === 'shortlist'
                  ? 'border-2 border-[#17162E] bg-[#FFD426] text-[#17162E] shadow-[2px_2px_0px_#17162E]'
                  : 'border-2 border-[#FFD426] bg-white text-[#17162E] shadow-[2px_2px_0px_#FFD426] hover:bg-[#FFF9D6] dark:bg-[#1C1A36] dark:text-[#F4F3FF] dark:hover:bg-[#2A2650]'
              }`}
            >
              <Bookmark className="h-4 w-4 shrink-0" />
              Shortlist
              <span className="rounded-md border border-[#17162E] bg-[#7666EE] px-1.5 py-0.5 text-[11px] font-extrabold text-white tabular-nums">
                {shortlistCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onTabChange('calendar')}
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
          <GroupSwitch group={student.group} onGroupChange={student.setGroup} />
          {/* Full right-side action buttons on wide desktop (>= 1280px) */}
          <div className="hidden items-center gap-2 xl:flex">
            <button
              type="button"
              onClick={onSuggest}
              className="inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-xl border-2 border-[#17162E] bg-[#2EE5B0] px-3 py-2 text-xs font-extrabold text-[#17162E] shadow-[2px_2px_0px_#17162E] transition-transform hover:-translate-y-0.5 active:translate-y-0"
            >
              <Plus className="h-4 w-4 shrink-0" />
              <span>Suggest program</span>
            </button>

            <button
              type="button"
              onClick={onReport}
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
                  onClick={() => openForm(onSuggest)}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-xs font-extrabold text-[#17162E] hover:bg-[#E6FCF5] dark:text-[#F8FAFC] dark:hover:bg-[#1C2336]"
                >
                  <Plus className="h-4 w-4 text-[#2BB896]" />
                  <span>Suggest a program</span>
                </button>
                <button
                  type="button"
                  onClick={() => openForm(onReport)}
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
            onClick={onToggleDark}
            aria-label="Toggle dark mode"
            className="shrink-0 rounded-xl border-2 border-[#17162E] bg-white p-2 text-[#17162E] shadow-[2px_2px_0px_#17162E] hover:bg-[#FFD426] dark:border-[#FFD426] dark:bg-[#1E1C38] dark:text-[#FFD426] dark:shadow-[2px_2px_0px_#FFD426]"
          >
            {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Fallback second nav row ONLY when screen is too narrow (< 900px) */}
      <div className="flex items-center gap-2 border-t border-[#E7E4F5] px-4 py-2 max-[359px]:gap-1.5 max-[359px]:px-2 dark:border-[#262442] min-[900px]:hidden">
        <button
          type="button"
          onClick={() => onTabChange('explorer')}
          className={`inline-flex flex-1 justify-center whitespace-nowrap items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs max-[359px]:px-1.5 font-bold ${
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
          onClick={() => onTabChange('shortlist')}
          className={`inline-flex flex-1 justify-center whitespace-nowrap items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs max-[359px]:px-1.5 font-bold ${
            tab === 'shortlist'
              ? 'border-2 border-[#17162E] bg-[#FFD426] text-[#17162E] shadow-[2px_2px_0px_#17162E]'
              : 'border-2 border-[#FFD426] bg-white text-[#17162E] dark:bg-[#1C1A36] dark:text-[#F4F3FF]'
          }`}
        >
          <Bookmark className="h-3.5 w-3.5 shrink-0" />
          Shortlist
          <span className="rounded bg-[#7666EE] px-1 text-[10px] font-extrabold text-white tabular-nums">
            {shortlistCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onTabChange('calendar')}
          className={`inline-flex flex-1 justify-center whitespace-nowrap items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs max-[359px]:px-1.5 font-bold ${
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
  );
}
