import type { ActiveTab, Program } from '../../types';

/** The programs a tab lists before any filter is applied. */
export function programsForTab(
  tab: ActiveTab,
  programs: Program[],
  shortlist: Set<string>
): Program[] {
  return tab === 'shortlist' ? programs.filter((p) => shortlist.has(p.id)) : programs;
}
