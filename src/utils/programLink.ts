import { currentId } from './currentId';

const PARAM = 'program';

/** The program named in the page address, or null. */
export const linkedProgramId = () =>
  currentId(new URLSearchParams(window.location.search).get(PARAM)?.trim() ?? '') || null;

/** The current address with another program in it, or none. The filters stay. */
export function addressWith(id: string | null): URL {
  const url = new URL(window.location.href);
  url.searchParams.delete(PARAM);
  if (id) url.searchParams.set(PARAM, id);
  return url;
}

/** The link to share. It leaves out the sender's own filters. A query needs no server rules, unlike a path. */
export function programLink(id: string): string {
  const url = new URL(window.location.pathname, window.location.origin);
  url.searchParams.set(PARAM, id);
  return url.href;
}
