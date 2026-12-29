import removedPrograms from '../../../data/removed-programs.json';

const removedById = new Map(removedPrograms.map((program) => [String(program.id), program]));

/** Why a saved or linked program is not in the data. */
export function removedText(id: string): string {
  const program = removedById.get(id);
  return program
    ? `${program.name} (${program.university}) was removed: ${program.reason}`
    : `The program with the number ${id} is not on Studienatlas. We do not know why.`;
}

export const isRemoved = (id: string) => removedById.has(id);
