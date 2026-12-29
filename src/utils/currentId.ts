import merged from '../../data/merged-programs.json';

/** Two entries for the same program became one. The number of the old entry leads to the one that stayed. */
export const currentId = (id: string): string =>
  Object.hasOwn(merged, id) ? (merged as Record<string, string>)[id] : id;
